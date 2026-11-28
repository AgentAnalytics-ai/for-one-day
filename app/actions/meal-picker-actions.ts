'use server'

import { createClient } from '@/lib/supabase/server'
import { firstName } from '@/lib/dinner-helper-grounding'
import { cleanMealTitleList } from '@/lib/meal-ai-shared'
import { getHouseholdWeekDateKeys, toHouseholdDateKey } from '@/lib/household-dates'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'
import type { MealSlot } from '@/lib/meal-slots'

export type MealPickerContext = {
  success: boolean
  householdNames: string[]
  favoriteTitles: string[]
  recentDinners: string[]
  /** Recent titles per slot (excluding today), newest first. */
  recentBySlot: Record<MealSlot, string[]>
  tonightTitle: string | null
  error?: string
}

type PlanHistoryRow = {
  plan_date: string
  title: string | null
  breakfast_title?: string | null
  lunch_title?: string | null
  snack_title?: string | null
}

function recentTitles(rows: PlanHistoryRow[], pick: (r: PlanHistoryRow) => string | null | undefined) {
  return cleanMealTitleList(rows.map(pick).filter((t): t is string => Boolean(t?.trim())))
}

export async function getMealPickerContext(): Promise<MealPickerContext> {
  const empty: MealPickerContext = {
    success: true,
    householdNames: [],
    favoriteTitles: [],
    recentDinners: [],
    recentBySlot: { breakfast: [], lunch: [], dinner: [], snack: [] },
    tonightTitle: null,
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { ...empty, success: false, error: 'Not authenticated' }

    const familyId = await resolveFamilyId(supabase, user.id)
    if (!familyId) return { ...empty, success: false, error: 'No household found' }

    const timezone = await resolveHouseholdTimezone(supabase, familyId)
    const tonight = toHouseholdDateKey(new Date(), timezone)
    const weekKeys = getHouseholdWeekDateKeys(new Date(), timezone)
    const lookback = new Date()
    lookback.setDate(lookback.getDate() - 28)
    const lookbackKey = toHouseholdDateKey(lookback, timezone)

    const [membersRes, ideasRes, plansRes, tonightRes] = await Promise.all([
      supabase
        .from('family_members')
        .select('user_id')
        .eq('family_id', familyId)
        .neq('user_id', user.id),
      supabase
        .from('meal_ideas')
        .select('title')
        .eq('family_id', familyId)
        .order('created_at', { ascending: false })
        .limit(24),
      supabase
        .from('meal_plans')
        .select('*')
        .eq('family_id', familyId)
        .gte('plan_date', lookbackKey)
        .lte('plan_date', weekKeys[6])
        .order('plan_date', { ascending: false }),
      supabase
        .from('meal_plans')
        .select('title')
        .eq('family_id', familyId)
        .eq('plan_date', tonight)
        .maybeSingle(),
    ])

    const memberIds = (membersRes.data ?? []).map((m) => m.user_id)
    let householdNames: string[] = []
    if (memberIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('full_name')
        .in('user_id', memberIds)
      householdNames = (profiles ?? [])
        .map((p) => firstName(p.full_name))
        .filter((n): n is string => Boolean(n))
    }

    const favoriteTitles = cleanMealTitleList((ideasRes.data ?? []).map((r) => r.title))
    const history = ((plansRes.data ?? []) as PlanHistoryRow[]).filter((r) => r.plan_date !== tonight)
    const recentBySlot: Record<MealSlot, string[]> = {
      breakfast: recentTitles(history, (r) => r.breakfast_title),
      lunch: recentTitles(history, (r) => r.lunch_title),
      dinner: recentTitles(history, (r) => r.title),
      snack: recentTitles(history, (r) => r.snack_title),
    }

    return {
      success: true,
      householdNames,
      favoriteTitles,
      recentDinners: recentBySlot.dinner,
      recentBySlot,
      tonightTitle: tonightRes.data?.title?.trim() || null,
    }
  } catch (error) {
    console.error('getMealPickerContext error:', error)
    return { ...empty, success: false, error: 'Could not load meal picks' }
  }
}

export async function getMealPickerAccess(): Promise<{ canUse: boolean }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { canUse: false }
  const canUse = await householdHasSharedPlan(supabase, user.id)
  return { canUse }
}
