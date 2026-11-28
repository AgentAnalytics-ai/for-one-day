'use server'

import { cache } from 'react'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { isMealSlot, type MealSlot } from '@/lib/meal-slots'

export type ListItemKind = 'shopping' | 'todo'

export type ListItem = {
  id: string
  title: string
  done: boolean
  sortOrder: number
  dueDate: string | null
  createdAt: string
}

const UPGRADE_MESSAGE =
  'Shared lists are part of Pro for your home. Upgrade to add groceries and to-dos your household can see together.'

const GLANCE_PREVIEW_LIMIT = 3

export type TodayListGlance = {
  success: boolean
  canEdit: boolean
  shopping: {
    openCount: number
    previewTitles: string[]
    /** Open grocery lines tagged to a planned meal (migration 015). */
    fromMealsCount: number
  }
  todo: {
    openCount: number
    previewTitles: string[]
  }
  error?: string
}

function mapListRow(row: {
  id: string
  title: string
  done: boolean
  sort_order: number
  due_date: string | null
  created_at: string
}): ListItem {
  return {
    id: row.id,
    title: row.title,
    done: row.done,
    sortOrder: row.sort_order,
    dueDate: row.due_date,
    createdAt: row.created_at,
  }
}

async function requireListAccess(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>>
  userId: string
  familyId: string
  canEdit: boolean
}> {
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

  return { supabase, userId: user.id, familyId, canEdit }
}

export async function getListPageData(): Promise<{
  success: boolean
  canEdit: boolean
  shopping: ListItem[]
  todos: ListItem[]
  error?: string
}> {
  try {
    const { supabase, familyId, canEdit } = await requireListAccess()

    const { data, error } = await supabase
      .from('list_items')
      .select('id, title, done, sort_order, due_date, created_at, kind')
      .eq('family_id', familyId)
      .order('done', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      return { success: false, canEdit: false, shopping: [], todos: [], error: error.message }
    }

    const rows = data ?? []
    return {
      success: true,
      canEdit,
      shopping: rows.filter((r) => r.kind === 'shopping').map(mapListRow),
      todos: rows.filter((r) => r.kind === 'todo').map(mapListRow),
    }
  } catch (error) {
    console.error('getListPageData error:', error)
    return {
      success: false,
      canEdit: false,
      shopping: [],
      todos: [],
      error: error instanceof Error ? error.message : 'Failed to load lists',
    }
  }
}

export async function getTodayListGlance(): Promise<TodayListGlance> {
  const empty: TodayListGlance = {
    success: true,
    canEdit: false,
    shopping: { openCount: 0, previewTitles: [], fromMealsCount: 0 },
    todo: { openCount: 0, previewTitles: [] },
  }

  try {
    const { supabase, familyId, canEdit } = await requireListAccess()

    let data: Array<{
      title: string
      done: boolean
      kind: string
      sort_order: number
      created_at: string
      meal_plan_date?: string | null
    }> | null = null
    let error: { code?: string; message?: string } | null = null

    ;({ data, error } = await supabase
      .from('list_items')
      .select('title, done, kind, sort_order, created_at, meal_plan_date')
      .eq('family_id', familyId)
      .eq('done', false)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }))

    if (isMissingMealSourceColumn(error)) {
      ;({ data, error } = await supabase
        .from('list_items')
        .select('title, done, kind, sort_order, created_at')
        .eq('family_id', familyId)
        .eq('done', false)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }))
    }

    if (error) {
      return { ...empty, success: false, error: error.message }
    }

    const rows = data ?? []
    const shoppingOpen = rows.filter((r) => r.kind === 'shopping')
    const todoOpen = rows.filter((r) => r.kind === 'todo')
    const fromMealsCount = shoppingOpen.filter((r) => Boolean(r.meal_plan_date)).length

    return {
      success: true,
      canEdit,
      shopping: {
        openCount: shoppingOpen.length,
        previewTitles: shoppingOpen
          .slice(0, GLANCE_PREVIEW_LIMIT)
          .map((r) => r.title),
        fromMealsCount,
      },
      todo: {
        openCount: todoOpen.length,
        previewTitles: todoOpen.slice(0, GLANCE_PREVIEW_LIMIT).map((r) => r.title),
      },
    }
  } catch (error) {
    console.error('getTodayListGlance error:', error)
    return empty
  }
}

export const getCachedTodayListGlance = cache(getTodayListGlance)

export async function addListItem(
  kind: ListItemKind,
  title: string
): Promise<{ success: boolean; item?: ListItem; error?: string }> {
  try {
    const trimmed = title.trim()
    if (!trimmed) {
      return { success: false, error: 'Enter an item name' }
    }

    const { supabase, userId, familyId, canEdit } = await requireListAccess()
    if (!canEdit) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const today = new Date().toISOString().slice(0, 10)

    const { data, error } = await supabase
      .from('list_items')
      .insert({
        family_id: familyId,
        kind,
        title: trimmed,
        created_by: userId,
        due_date: kind === 'todo' ? today : null,
      })
      .select('id, title, done, sort_order, due_date, created_at')
      .single()

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath('/lists')
    revalidatePath('/dashboard')

    return {
      success: true,
      item: {
        id: data.id,
        title: data.title,
        done: data.done,
        sortOrder: data.sort_order,
        dueDate: data.due_date,
        createdAt: data.created_at,
      },
    }
  } catch (error) {
    console.error('addListItem error:', error)
    return { success: false, error: 'Failed to add item' }
  }
}

/** The planned meal a grocery item was added for. */
export type GroceryMealSource = { planDate: string; slot: MealSlot }

/** list_items.meal_plan_date / meal_slot arrive with migration 015. */
function isMissingMealSourceColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (error.code !== '42703' && error.code !== 'PGRST204') return false
  return /meal_plan_date|meal_slot/.test(error.message ?? '')
}

export async function addShoppingItems(
  titles: string[],
  source?: GroceryMealSource
): Promise<{ success: boolean; itemsAdded: number; error?: string }> {
  try {
    const unique = [...new Set(titles.map((t) => t.trim()).filter(Boolean))]
    if (unique.length === 0) {
      return { success: true, itemsAdded: 0 }
    }

    const { supabase, userId, familyId, canEdit } = await requireListAccess()
    if (!canEdit) {
      return { success: false, itemsAdded: 0, error: UPGRADE_MESSAGE }
    }

    const rows = unique.map((title) => ({
      family_id: familyId,
      kind: 'shopping' as const,
      title,
      created_by: userId,
    }))
    const tag =
      source && isMealSlot(source.slot)
        ? { meal_plan_date: source.planDate, meal_slot: source.slot }
        : null

    let { data, error } = await supabase
      .from('list_items')
      .insert(tag ? rows.map((r) => ({ ...r, ...tag })) : rows)
      .select('id')
    if (tag && isMissingMealSourceColumn(error)) {
      ;({ data, error } = await supabase.from('list_items').insert(rows).select('id'))
    }

    if (error) {
      return { success: false, itemsAdded: 0, error: error.message }
    }

    revalidatePath('/lists')
    revalidatePath('/dashboard')

    return { success: true, itemsAdded: data?.length ?? 0 }
  } catch (error) {
    console.error('addShoppingItems error:', error)
    return { success: false, itemsAdded: 0, error: 'Failed to add items' }
  }
}

export async function toggleListItem(
  id: string,
  done: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase, familyId, canEdit } = await requireListAccess()
    if (!canEdit) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const { error } = await supabase
      .from('list_items')
      .update({ done })
      .eq('id', id)
      .eq('family_id', familyId)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath('/lists')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    console.error('toggleListItem error:', error)
    return { success: false, error: 'Failed to update item' }
  }
}

export async function deleteListItem(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase, familyId, canEdit } = await requireListAccess()
    if (!canEdit) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const { error } = await supabase
      .from('list_items')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath('/lists')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    console.error('deleteListItem error:', error)
    return { success: false, error: 'Failed to remove item' }
  }
}

/** Unbought groceries for a planned meal: tagged to it, or (older items) matching its usual ingredients. */
export async function getMealGroceriesOnList(
  source: GroceryMealSource,
  mealTitle: string
): Promise<{ success: boolean; items: Array<{ id: string; title: string }> }> {
  try {
    const { supabase, familyId } = await requireListAccess()

    const [tagged, open, cached] = await Promise.all([
      supabase
        .from('list_items')
        .select('id, title')
        .eq('family_id', familyId)
        .eq('kind', 'shopping')
        .eq('done', false)
        .eq('meal_plan_date', source.planDate)
        .eq('meal_slot', source.slot),
      supabase
        .from('list_items')
        .select('id, title')
        .eq('family_id', familyId)
        .eq('kind', 'shopping')
        .eq('done', false),
      supabase
        .from('meal_grocery_cache')
        .select('items')
        .eq('family_id', familyId)
        .eq('meal_key', mealTitle.trim().toLowerCase().replace(/\s+/g, ' '))
        .maybeSingle(),
    ])

    const byId = new Map<string, { id: string; title: string }>()
    if (!tagged.error) for (const row of tagged.data ?? []) byId.set(row.id, row)

    const usual = new Set(
      (Array.isArray(cached.data?.items) ? (cached.data.items as string[]) : []).map((i) => i.trim().toLowerCase())
    )
    if (usual.size > 0) {
      for (const row of open.data ?? []) {
        if (usual.has(row.title.trim().toLowerCase())) byId.set(row.id, row)
      }
    }

    return { success: true, items: [...byId.values()] }
  } catch (error) {
    console.error('getMealGroceriesOnList error:', error)
    return { success: false, items: [] }
  }
}

export async function deleteShoppingItems(
  ids: string[]
): Promise<{ success: boolean; removed: number; error?: string }> {
  if (ids.length === 0) return { success: true, removed: 0 }
  try {
    const { supabase, familyId, canEdit } = await requireListAccess()
    if (!canEdit) {
      return { success: false, removed: 0, error: UPGRADE_MESSAGE }
    }

    const { data, error } = await supabase
      .from('list_items')
      .delete()
      .in('id', ids.slice(0, 50))
      .eq('family_id', familyId)
      .eq('kind', 'shopping')
      .eq('done', false)
      .select('id')

    if (error) {
      return { success: false, removed: 0, error: error.message }
    }

    revalidatePath('/lists')
    revalidatePath('/dashboard')
    return { success: true, removed: data?.length ?? 0 }
  } catch (error) {
    console.error('deleteShoppingItems error:', error)
    return { success: false, removed: 0, error: 'Failed to remove items' }
  }
}
