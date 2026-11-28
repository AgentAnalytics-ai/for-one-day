'use server'

import { cache } from 'react'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  buildHouseholdDaysAhead,
  getHouseholdDaysAhead,
  MEAL_PLAN_DAYS,
  SPECIAL_MEAL_MAX_DAYS,
  toHouseholdDateKey,
  type HouseholdWeekDay,
} from '@/lib/household-dates'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'
import {
  defaultMealSlotForTime,
  emptyDayMeals,
  isMealSlot,
  MEAL_SLOT_COLUMN,
  MEAL_SLOTS,
  type DayMeals,
  type MealSlot,
} from '@/lib/meal-slots'

const UPGRADE_MESSAGE =
  'Meal planning is part of Pro for your home. Upgrade to plan meals your household shares.'

export type MealPlanRow = {
  id: string
  planDate: string
  /** Dinner */
  title: string | null
  breakfastTitle: string | null
  lunchTitle: string | null
  snackTitle: string | null
  /** Slots set as special meals — AI week plans never replace these. */
  specialSlots: MealSlot[]
}

export type SpecialMeal = { planDate: string; slot: MealSlot; title: string }

export type UpcomingSpecialMeals = { success: boolean; meals: SpecialMeal[]; needsMigration?: boolean }

export type TonightMealGlance = {
  success: boolean
  canEdit: boolean
  planDate: string
  /** Dinner */
  title: string | null
  meals: DayMeals
  specialSlots: MealSlot[]
  /** The meal slot that fits the household's current local time. */
  defaultSlot: MealSlot
  error?: string
}

export type WeekMealsData = {
  success: boolean
  canEdit: boolean
  days: (HouseholdWeekDay & { meal: MealPlanRow | null })[]
  error?: string
}

async function requireMealAccess() {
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
  const timezone = await resolveHouseholdTimezone(supabase, familyId)
  return { supabase, userId: user.id, familyId, canEdit, timezone }
}

type MealRowRecord = {
  id: string
  plan_date: string
  title: string | null
  breakfast_title?: string | null
  lunch_title?: string | null
  snack_title?: string | null
  special_slots?: string[] | null
}

function mapMealRow(row: MealRowRecord): MealPlanRow {
  return {
    id: row.id,
    planDate: row.plan_date,
    title: row.title?.trim() || null,
    breakfastTitle: row.breakfast_title?.trim() || null,
    lunchTitle: row.lunch_title?.trim() || null,
    snackTitle: row.snack_title?.trim() || null,
    specialSlots: (row.special_slots ?? []).filter(isMealSlot),
  }
}

function toDayMeals(meal: MealPlanRow | null): DayMeals {
  if (!meal) return emptyDayMeals()
  return {
    breakfast: meal.breakfastTitle,
    lunch: meal.lunchTitle,
    dinner: meal.title,
    snack: meal.snackTitle,
  }
}

function householdDefaultSlot(timeZone?: string): MealSlot {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 18)
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return defaultMealSlotForTime(hour, minute)
}

const MEAL_SELECT = 'id, plan_date, title, breakfast_title, lunch_title, snack_title, special_slots'
const MEAL_SELECT_WITHOUT_SNACK = 'id, plan_date, title, breakfast_title, lunch_title'
const MIGRATION_015_HINT =
  'meal_plans is missing migration 015 (snack slot, optional dinner, special meals) — run supabase/migrations/015_meal_slots_snack.sql'

type QueryResult<T> = { data: T | null; error: { code?: string; message: string } | null }

function isMissingSnackColumn(error: { code?: string } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204'
}

/** Runs a meal query that works both before and after migration 015 (`has015`: snack + special meals). */
async function withMealColumns<T>(
  run: (select: string, has015: boolean) => PromiseLike<QueryResult<T>>
): Promise<QueryResult<T>> {
  const first = await run(MEAL_SELECT, true)
  if (!isMissingSnackColumn(first.error)) return first
  console.warn(MIGRATION_015_HINT)
  return run(MEAL_SELECT_WITHOUT_SNACK, false)
}

export async function getTonightMealGlance(): Promise<TonightMealGlance> {
  try {
    const { supabase, familyId, canEdit, timezone } = await requireMealAccess()
    const planDate = toHouseholdDateKey(new Date(), timezone)
    const defaultSlot = householdDefaultSlot(timezone)
    const empty: TonightMealGlance = {
      success: true,
      canEdit: false,
      planDate,
      title: null,
      meals: emptyDayMeals(),
      specialSlots: [],
      defaultSlot,
    }

    const { data, error } = await withMealColumns<MealRowRecord>((select) =>
      supabase
        .from('meal_plans')
        .select(select)
        .eq('family_id', familyId)
        .eq('plan_date', planDate)
        .maybeSingle<MealRowRecord>()
    )

    if (error) {
      console.error('getTonightMealGlance query error:', error.message)
      // Keep editing available — a failed read shouldn't hide planning.
      return { ...empty, canEdit, success: false, error: error.message }
    }

    const row = data ? mapMealRow(data) : null
    const meals = toDayMeals(row)
    return {
      success: true,
      canEdit,
      planDate,
      title: meals.dinner,
      meals,
      specialSlots: row?.specialSlots ?? [],
      defaultSlot,
    }
  } catch (error) {
    console.error('getTonightMealGlance error:', error)
    return {
      success: true,
      canEdit: false,
      planDate: toHouseholdDateKey(new Date()),
      title: null,
      meals: emptyDayMeals(),
      specialSlots: [],
      defaultSlot: householdDefaultSlot(),
    }
  }
}

export const getCachedTonightMealGlance = cache(getTonightMealGlance)

export async function getWeekMealsData(): Promise<WeekMealsData> {
  const empty: WeekMealsData = {
    success: true,
    canEdit: false,
    days: [],
  }

  try {
    const { supabase, familyId, canEdit, timezone } = await requireMealAccess()
    // Planning looks forward: today plus the next six days, never days already gone.
    const weekDays = buildHouseholdDaysAhead(MEAL_PLAN_DAYS, new Date(), timezone)
    const keys = weekDays.map((d) => d.dateKey)

    const { data, error } = await withMealColumns<MealRowRecord[]>((select) =>
      supabase
        .from('meal_plans')
        .select(select)
        .eq('family_id', familyId)
        .in('plan_date', keys)
        .order('plan_date', { ascending: true })
        .returns<MealRowRecord[]>()
    )

    if (error) {
      console.error('getWeekMealsData query error:', error.message)
      return {
        ...empty,
        canEdit,
        success: false,
        days: weekDays.map((d) => ({ ...d, meal: null })),
        error: error.message,
      }
    }

    const byDate = new Map((data ?? []).map((row) => [row.plan_date, mapMealRow(row)]))

    return {
      success: true,
      canEdit,
      days: weekDays.map((day) => ({
        ...day,
        meal: byDate.get(day.dateKey) ?? null,
      })),
    }
  } catch (error) {
    console.error('getWeekMealsData error:', error)
    return {
      ...empty,
      days: buildHouseholdDaysAhead(MEAL_PLAN_DAYS).map((d) => ({ ...d, meal: null })),
    }
  }
}

export const getCachedWeekMealsData = cache(getWeekMealsData)

async function fetchMealRow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  familyId: string,
  planDate: string
) {
  const { data } = await withMealColumns<MealRowRecord>((select) =>
    supabase
      .from('meal_plans')
      .select(select)
      .eq('family_id', familyId)
      .eq('plan_date', planDate)
      .maybeSingle<MealRowRecord>()
  )
  return data ? mapMealRow(data) : null
}

/** Sets (or clears, when blank) dinner for a day. */
export async function setMealPlan(
  planDate: string,
  title: string
): Promise<{ success: boolean; meal?: MealPlanRow; error?: string }> {
  return setDayMeals(planDate, { dinner: title })
}

/** Sets (or clears, when blank) one meal slot for a day, keeping the others. */
export async function setMealSlot(
  planDate: string,
  slot: MealSlot,
  title: string | null
): Promise<{ success: boolean; meal?: MealPlanRow; error?: string }> {
  return setDayMeals(planDate, { [slot]: title })
}

export async function setDayMeals(
  planDate: string,
  meals: Partial<DayMeals>
): Promise<{ success: boolean; meal?: MealPlanRow; error?: string }> {
  return saveDayMeals(planDate, meals)
}

const BEYOND_WEEK_MESSAGE =
  'Everyday meals plan up to 7 days ahead — add a holiday or birthday as a special meal.'

type SaveOptions = {
  /** The slots being set are special meals (any date up to a year out). */
  special?: boolean
  /** AI week plans: leave special slots exactly as they are. */
  keepSpecial?: boolean
}

async function saveDayMeals(
  planDate: string,
  meals: Partial<DayMeals>,
  options: SaveOptions = {}
): Promise<{ success: boolean; meal?: MealPlanRow; error?: string }> {
  try {
    const { supabase, userId, familyId, canEdit, timezone } = await requireMealAccess()
    if (!canEdit) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const setsAMeal = Object.values(meals).some((v) => typeof v === 'string' && v.trim())
    if (setsAMeal) {
      const window = getHouseholdDaysAhead(options.special ? SPECIAL_MEAL_MAX_DAYS : MEAL_PLAN_DAYS, new Date(), timezone)
      if (!window.includes(planDate)) {
        return {
          success: false,
          error: options.special ? 'Pick a date within the next year.' : BEYOND_WEEK_MESSAGE,
        }
      }
    }

    if (options.special) {
      const probe = await supabase.from('meal_plans').select('special_slots').limit(1)
      if (isMissingSnackColumn(probe.error)) {
        console.warn(MIGRATION_015_HINT)
        return { success: false, error: 'Special meals need a quick database update (migration 015).' }
      }
    }

    const existingRow = await fetchMealRow(supabase, familyId, planDate)
    const existing = toDayMeals(existingRow)
    const next: DayMeals = { ...existing }
    const special = new Set<MealSlot>(existingRow?.specialSlots ?? [])
    for (const slot of Object.keys(meals) as MealSlot[]) {
      const value = meals[slot]
      if (value === undefined) continue
      if (options.keepSpecial && special.has(slot)) continue
      next[slot] = value?.trim() || null
      // Renaming a special meal keeps it special; clearing it removes the mark.
      if (!next[slot]) special.delete(slot)
      else if (options.special) special.add(slot)
    }

    if (!next.breakfast && !next.lunch && !next.dinner && !next.snack) {
      const cleared = await clearMealPlan(planDate)
      return cleared.success ? { success: true } : cleared
    }

    const { data, error } = await withMealColumns<MealRowRecord>((select, has015) =>
      supabase
        .from('meal_plans')
        .upsert(
          {
            family_id: familyId,
            plan_date: planDate,
            [MEAL_SLOT_COLUMN.dinner]: next.dinner,
            [MEAL_SLOT_COLUMN.breakfast]: next.breakfast,
            [MEAL_SLOT_COLUMN.lunch]: next.lunch,
            ...(has015
              ? { [MEAL_SLOT_COLUMN.snack]: next.snack, special_slots: MEAL_SLOTS.filter((s) => special.has(s)) }
              : {}),
            created_by: userId,
          },
          { onConflict: 'family_id,plan_date' }
        )
        .select(select)
        .single<MealRowRecord>()
    )

    if (error || !data) {
      if (error?.code === '23502' || isMissingSnackColumn(error)) {
        console.warn(MIGRATION_015_HINT)
        return {
          success: false,
          error: 'Planning breakfast, lunch, or snacks needs a quick database update (migration 015).',
        }
      }
      return { success: false, error: error?.message ?? 'Failed to save meal' }
    }

    revalidatePath('/week')
    revalidatePath('/dashboard')
    return { success: true, meal: mapMealRow(data) }
  } catch (error) {
    console.error('setDayMeals error:', error)
    return { success: false, error: 'Failed to save meals' }
  }
}

export async function applyWeekMealSuggestions(
  days: Array<{
    planDate: string
    breakfast?: string | null
    lunch?: string | null
    dinner?: string | null
  }>
): Promise<{ success: boolean; saved: number; failed?: number; error?: string }> {
  const results = await Promise.all(
    days.map((day) =>
      saveDayMeals(
        day.planDate,
        { breakfast: day.breakfast, lunch: day.lunch, dinner: day.dinner },
        { keepSpecial: true }
      )
    )
  )
  const saved = results.filter((r) => r.success).length
  const failed = results.find((r) => !r.success)
  if (saved === 0 && failed) return { success: false, saved, error: failed.error }
  if (failed) return { success: true, saved, failed: results.length - saved, error: failed.error }
  return { success: true, saved }
}

export async function clearMealPlan(
  planDate: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase, familyId, canEdit } = await requireMealAccess()
    if (!canEdit) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const { error } = await supabase
      .from('meal_plans')
      .delete()
      .eq('family_id', familyId)
      .eq('plan_date', planDate)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath('/week')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    console.error('clearMealPlan error:', error)
    return { success: false, error: 'Failed to clear meal' }
  }
}

/** Thanksgiving three months out, a birthday dinner — the only meals planned past 7 days. */
export async function addSpecialMeal(input: {
  planDate: string
  slot: MealSlot
  title: string
}): Promise<{ success: boolean; error?: string }> {
  const title = input.title?.trim().slice(0, 80) ?? ''
  if (!title) return { success: false, error: 'Name the meal — e.g. Thanksgiving Dinner.' }
  if (!isMealSlot(input.slot)) return { success: false, error: 'Pick breakfast, lunch, dinner or snack.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.planDate ?? '')) return { success: false, error: 'Pick a date.' }
  const result = await saveDayMeals(input.planDate, { [input.slot]: title }, { special: true })
  return result.success ? { success: true } : { success: false, error: result.error }
}

export async function removeSpecialMeal(planDate: string, slot: MealSlot): Promise<{ success: boolean; error?: string }> {
  if (!isMealSlot(slot)) return { success: false, error: 'Unknown meal.' }
  const result = await saveDayMeals(planDate, { [slot]: null })
  return result.success ? { success: true } : { success: false, error: result.error }
}

/** Special meals after today, soonest first. */
export async function getUpcomingSpecialMeals(): Promise<UpcomingSpecialMeals> {
  try {
    const { supabase, familyId, timezone } = await requireMealAccess()
    const todayKey = toHouseholdDateKey(new Date(), timezone)

    const { data, error } = await supabase
      .from('meal_plans')
      .select(MEAL_SELECT)
      .eq('family_id', familyId)
      .gt('plan_date', todayKey)
      .neq('special_slots', '{}')
      .order('plan_date', { ascending: true })
      .limit(6)
      .returns<MealRowRecord[]>()

    if (error) {
      if (isMissingSnackColumn(error)) return { success: true, meals: [], needsMigration: true }
      console.error('getUpcomingSpecialMeals query error:', error.message)
      return { success: false, meals: [] }
    }

    const meals = (data ?? []).flatMap((row) => {
      const plan = mapMealRow(row)
      const dayMeals = toDayMeals(plan)
      return MEAL_SLOTS.filter((s) => plan.specialSlots.includes(s) && dayMeals[s]).map((slot) => ({
        planDate: plan.planDate,
        slot,
        title: dayMeals[slot]!,
      }))
    })
    return { success: true, meals: meals.slice(0, 4) }
  } catch (error) {
    console.error('getUpcomingSpecialMeals error:', error)
    return { success: false, meals: [] }
  }
}
