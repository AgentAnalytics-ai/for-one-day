'use server'

import { revalidatePath } from 'next/cache'
import { generateDinnerHelperPlan, type DinnerHelperPlan } from '@/lib/dinner-helper-ai'
import { firstName } from '@/lib/dinner-helper-grounding'
import { isOpenAiConfigured } from '@/lib/ai'
import { AI_CREDIT_COST, AI_NOTICE_MESSAGES, consumeAiCredits } from '@/lib/ai-usage'
import { cleanMealTitleList } from '@/lib/meal-ai-shared'
import { toHouseholdDateKey } from '@/lib/household-dates'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'
import { createClient } from '@/lib/supabase/server'
import { setMealSlot } from '@/app/actions/meal-actions'
import type { MealSlot } from '@/lib/meal-slots'
import { addShoppingItems } from '@/app/actions/list-actions'

const UPGRADE_MESSAGE =
  'Dinner walk-throughs are included with Pro for your home.'

function householdNowLabel(timeZone: string): string {
  return new Date().toLocaleString('en-US', {
    timeZone,
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

async function getOtherHouseholdFirstNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
  familyId: string,
  currentUserId: string
): Promise<string[]> {
  const { data: memberRows } = await supabase
    .from('family_members')
    .select('user_id')
    .eq('family_id', familyId)
    .neq('user_id', currentUserId)

  const ids = (memberRows ?? []).map((m) => m.user_id)
  if (ids.length === 0) return []

  const { data: profiles } = await supabase
    .from('profiles')
    .select('full_name')
    .in('user_id', ids)

  return (profiles ?? [])
    .map((p) => firstName(p.full_name))
    .filter((n): n is string => Boolean(n))
}

async function getOpenShoppingTitles(
  supabase: Awaited<ReturnType<typeof createClient>>,
  familyId: string
): Promise<string[]> {
  const { data } = await supabase
    .from('list_items')
    .select('title')
    .eq('family_id', familyId)
    .eq('kind', 'shopping')
    .eq('done', false)
    .order('sort_order', { ascending: true })
    .limit(24)

  return (data ?? []).map((r) => r.title).filter(Boolean)
}

async function getRecentDinnerTitles(
  supabase: Awaited<ReturnType<typeof createClient>>,
  familyId: string,
  excludeDate: string,
  timeZone: string
): Promise<string[]> {
  const lookback = new Date()
  lookback.setDate(lookback.getDate() - 28)
  const lookbackKey = toHouseholdDateKey(lookback, timeZone)

  const { data } = await supabase
    .from('meal_plans')
    .select('title, plan_date')
    .eq('family_id', familyId)
    .gte('plan_date', lookbackKey)
    .neq('plan_date', excludeDate)
    .order('plan_date', { ascending: false })
    .limit(12)

  return cleanMealTitleList((data ?? []).map((r) => r.title).filter((t): t is string => Boolean(t)))
}

async function mergeFavoriteNotes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  familyId: string,
  mealHint: string,
  notes?: string
): Promise<string | undefined> {
  const fromInput = notes?.trim()
  if (fromInput) return fromInput

  const { data } = await supabase
    .from('meal_ideas')
    .select('notes')
    .eq('family_id', familyId)
    .ilike('title', mealHint.trim())
    .limit(1)
    .maybeSingle()

  return data?.notes?.trim() || undefined
}

async function requireDinnerHelperAccess() {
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

  const canUse = await householdHasSharedPlan(supabase, user.id)
  const timezone = await resolveHouseholdTimezone(supabase, familyId)
  const householdNames = await getOtherHouseholdFirstNames(supabase, familyId, user.id)

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('user_id', user.id)
    .maybeSingle()

  const cookName = firstName(profile?.full_name)
  const shoppingOnList = await getOpenShoppingTitles(supabase, familyId)

  return {
    canUse,
    planDate: toHouseholdDateKey(new Date(), timezone),
    timezone,
    householdNames,
    cookName,
    shoppingOnList,
    supabase,
    userId: user.id,
    familyId,
  }
}

export async function runDinnerHelper(input: {
  mealHint: string
  notes?: string
  servingTime?: string
}): Promise<{ success: boolean; plan?: DinnerHelperPlan; error?: string }> {
  try {
    const { canUse, householdNames, cookName, shoppingOnList, supabase, userId, familyId, timezone } =
      await requireDinnerHelperAccess()
    if (!canUse) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const mealHint = input.mealHint.trim().slice(0, 120)
    const inputNotes = input.notes?.trim().slice(0, 400) || undefined
    if (!mealHint && !inputNotes) {
      return {
        success: false,
        error: 'What’s for dinner? A meal name or a quick note is enough.',
      }
    }

    const gate = await consumeAiCredits(supabase, {
      userId,
      familyId,
      cost: AI_CREDIT_COST.dinnerHelper,
    })
    if (!gate.ok) {
      return { success: false, error: gate.message }
    }

    const planDate = toHouseholdDateKey(new Date(), timezone)
    const notes = await mergeFavoriteNotes(supabase, familyId, mealHint || 'Dinner tonight', inputNotes)
    const recentDinners = await getRecentDinnerTitles(supabase, familyId, planDate, timezone)

    const plan = await generateDinnerHelperPlan({
      mealHint: mealHint || 'Dinner tonight',
      notes,
      servingTime: input.servingTime,
      nowLabel: householdNowLabel(timezone),
      timezone,
      cookName,
      householdNames,
      shoppingOnList,
      recentDinners,
    })

    if (!plan) {
      return {
        success: false,
        error: isOpenAiConfigured()
          ? 'Couldn’t pull this together — give it another try in a moment.'
          : AI_NOTICE_MESSAGES.off,
      }
    }

    return { success: true, plan }
  } catch (error) {
    console.error('runDinnerHelper error:', error)
    return { success: false, error: 'Something went wrong. Try again.' }
  }
}

export async function applyDinnerHelperResults(input: {
  planDate: string
  mealTitle?: string
  slot?: MealSlot
  shoppingItems?: string[]
}): Promise<{
  success: boolean
  mealSaved: boolean
  itemsAdded: number
  error?: string
}> {
  try {
    const { canUse, planDate } = await requireDinnerHelperAccess()
    if (!canUse) {
      return { success: false, mealSaved: false, itemsAdded: 0, error: UPGRADE_MESSAGE }
    }

    const date = input.planDate || planDate
    let mealSaved = false
    let itemsAdded = 0

    if (input.mealTitle?.trim()) {
      const meal = await setMealSlot(date, input.slot ?? 'dinner', input.mealTitle.trim())
      mealSaved = meal.success
      if (!meal.success) {
        return { success: false, mealSaved: false, itemsAdded: 0, error: meal.error }
      }
    }

    const items = (input.shoppingItems ?? []).map((s) => s.trim()).filter(Boolean)
    const bulk = await addShoppingItems(items)
    if (!bulk.success) {
      return { success: false, mealSaved, itemsAdded: 0, error: bulk.error }
    }
    itemsAdded = bulk.itemsAdded

    revalidatePath('/week')
    revalidatePath('/dashboard')
    revalidatePath('/lists')

    return { success: true, mealSaved, itemsAdded }
  } catch (error) {
    console.error('applyDinnerHelperResults error:', error)
    return { success: false, mealSaved: false, itemsAdded: 0, error: 'Could not save.' }
  }
}
