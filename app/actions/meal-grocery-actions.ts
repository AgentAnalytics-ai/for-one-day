'use server'

import { revalidatePath } from 'next/cache'
import { AI_CREDIT_COST, consumeAiCredits, type AiNotice } from '@/lib/ai-usage'
import { filterShoppingSuggestions } from '@/lib/dinner-helper-grounding'
import { generateMealGroceryItems } from '@/lib/meal-grocery-ai'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { createClient } from '@/lib/supabase/server'
import { addShoppingItems, type GroceryMealSource } from '@/app/actions/list-actions'

const UPGRADE_MESSAGE =
  'Shared lists are part of Pro for your home. Upgrade to add groceries your household can see together.'

function mealCacheKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ')
}

async function requireMealGroceryAccess() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Not authenticated')
  }

  const familyId = await resolveFamilyId(supabase, user.id)
  if (!familyId) {
    throw new Error('No household found')
  }

  const canEdit = await householdHasSharedPlan(supabase, user.id)

  const { data } = await supabase
    .from('list_items')
    .select('title')
    .eq('family_id', familyId)
    .eq('kind', 'shopping')
    .eq('done', false)
    .order('sort_order', { ascending: true })
    .limit(32)

  const shoppingOnList = (data ?? []).map((r) => r.title).filter(Boolean)

  return { supabase, userId: user.id, familyId, canEdit, shoppingOnList }
}

export async function runMealGrocerySuggestions(mealTitle: string): Promise<{
  success: boolean
  items: string[]
  source: 'ai' | 'cache' | 'none'
  notice?: AiNotice
  noticeMessage?: string
  error?: string
}> {
  try {
    const { supabase, userId, familyId, canEdit, shoppingOnList } =
      await requireMealGroceryAccess()
    if (!canEdit) {
      return { success: false, items: [], source: 'none', error: UPGRADE_MESSAGE }
    }

    const title = mealTitle.trim()
    if (!title) {
      return { success: false, items: [], source: 'none', error: 'No meal selected' }
    }

    const mealKey = mealCacheKey(title)
    const { data: cached } = await supabase
      .from('meal_grocery_cache')
      .select('items')
      .eq('family_id', familyId)
      .eq('meal_key', mealKey)
      .maybeSingle()

    if (Array.isArray(cached?.items)) {
      const items = filterShoppingSuggestions(cached.items as string[], shoppingOnList)
      return { success: true, items, source: 'cache' }
    }

    const gate = await consumeAiCredits(supabase, {
      userId,
      familyId,
      cost: AI_CREDIT_COST.groceries,
    })
    if (!gate.ok) {
      return {
        success: true,
        items: [],
        source: 'none',
        notice: gate.notice,
        noticeMessage: gate.message,
      }
    }

    const raw = await generateMealGroceryItems({ mealTitle: title, shoppingOnList })

    if (raw.length > 0) {
      const { error: cacheError } = await supabase
        .from('meal_grocery_cache')
        .upsert({ family_id: familyId, meal_key: mealKey, items: raw }, { onConflict: 'family_id,meal_key' })
      if (cacheError) {
        console.error('meal_grocery_cache upsert failed:', cacheError.message)
      }
    }

    const items = filterShoppingSuggestions(raw, shoppingOnList)

    return {
      success: true,
      items,
      source: items.length > 0 ? 'ai' : 'none',
    }
  } catch (error) {
    console.error('runMealGrocerySuggestions error:', error)
    return { success: false, items: [], source: 'none', error: 'Could not load grocery ideas.' }
  }
}

export async function addMealGroceries(
  items: string[],
  source?: GroceryMealSource
): Promise<{
  success: boolean
  itemsAdded: number
  error?: string
}> {
  try {
    const { canEdit } = await requireMealGroceryAccess()
    if (!canEdit) {
      return { success: false, itemsAdded: 0, error: UPGRADE_MESSAGE }
    }

    const result = await addShoppingItems(items, source)
    if (!result.success) {
      return { success: false, itemsAdded: 0, error: result.error }
    }

    revalidatePath('/week')
    revalidatePath('/dashboard')
    revalidatePath('/lists')

    return { success: true, itemsAdded: result.itemsAdded }
  } catch (error) {
    console.error('addMealGroceries error:', error)
    return { success: false, itemsAdded: 0, error: 'Could not add to groceries.' }
  }
}
