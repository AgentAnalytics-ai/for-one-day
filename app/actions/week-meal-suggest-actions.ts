'use server'

import { getWeekScheduleData } from '@/app/actions/calendar-actions'
import { applyWeekMealSuggestions, getCachedWeekMealsData, type WeekMealsData } from '@/app/actions/meal-actions'
import { getCachedMealIdeas } from '@/app/actions/meal-idea-actions'
import { getMealPickerContext } from '@/app/actions/meal-picker-actions'
import {
  favoriteTitlesFromIdeas,
  generateWeekMealSuggestions,
  refineWeekMealSuggestions,
  type WeekMealDaySuggestion,
  type WeekMealSuggestPlan,
} from '@/lib/week-meal-suggest-ai'
import { isOpenAiConfigured } from '@/lib/ai'
import { AI_CREDIT_COST, AI_NOTICE_MESSAGES, consumeAiCredits } from '@/lib/ai-usage'
import { getHouseholdKitchenRules } from '@/app/actions/household-actions'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'
import type { MealSlot } from '@/lib/meal-slots'
import { createClient } from '@/lib/supabase/server'

const UPGRADE_MESSAGE = 'Meal ideas for your week are included with Pro for your home.'

/** Special meals (Thanksgiving, a birthday) always come back exactly as planned. */
function lockSpecialMeals(plan: WeekMealSuggestPlan, days: WeekMealsData['days']): WeekMealSuggestPlan {
  const byDate = new Map(days.map((d) => [d.dateKey, d.meal]))
  return {
    days: plan.days.map((day) => {
      const meal = byDate.get(day.planDate)
      if (!meal?.specialSlots.length) return day
      const locked = { ...day }
      if (meal.specialSlots.includes('breakfast')) locked.breakfast = meal.breakfastTitle
      if (meal.specialSlots.includes('lunch')) locked.lunch = meal.lunchTitle
      if (meal.specialSlots.includes('dinner')) locked.dinner = meal.title
      return locked
    }),
  }
}

async function requireWeekSuggestAccess() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const familyId = await resolveFamilyId(supabase, user.id)
  if (!familyId) throw new Error('No household found')

  const canUse = await householdHasSharedPlan(supabase, user.id)
  return { canUse, supabase, userId: user.id, familyId }
}

export async function runWeekMealSuggest(input: {
  notes?: string
  includeBreakfast?: boolean
  includeLunch?: boolean
  includeDinner?: boolean
}): Promise<{ success: boolean; plan?: WeekMealSuggestPlan; error?: string }> {
  try {
    const { canUse, supabase, userId, familyId } = await requireWeekSuggestAccess()
    if (!canUse) {
      return { success: false, error: UPGRADE_MESSAGE }
    }

    const gate = await consumeAiCredits(supabase, {
      userId,
      familyId,
      cost: AI_CREDIT_COST.weekPlan,
    })
    if (!gate.ok) {
      return { success: false, error: gate.message }
    }

    const [weekData, scheduleData, ideasData, pickerCtx] = await Promise.all([
      getCachedWeekMealsData(),
      getWeekScheduleData(),
      getCachedMealIdeas(),
      getMealPickerContext(),
    ])

    if (!weekData.success) {
      return { success: false, error: weekData.error ?? 'Could not load this week.' }
    }

    const eventsByDate = scheduleData.eventsByDate ?? {}
    const [timezone, kitchenRules] = await Promise.all([
      resolveHouseholdTimezone(supabase, familyId),
      getHouseholdKitchenRules(supabase, familyId),
    ])

    const existingDays = weekData.days.map((day) => {
      const events = eventsByDate[day.dateKey] ?? []
      const special = new Set(day.meal?.specialSlots ?? [])
      const mark = (slot: MealSlot, title: string | null | undefined) =>
        title ? (special.has(slot) ? `${title} (special occasion — keep exactly)` : title) : null
      return {
        planDate: day.dateKey,
        weekday: day.weekdayShort,
        breakfast: mark('breakfast', day.meal?.breakfastTitle),
        lunch: mark('lunch', day.meal?.lunchTitle),
        dinner: mark('dinner', day.meal?.title),
        eventCount: events.length,
        isBusy: events.length >= 3,
      }
    })

    const plan = await generateWeekMealSuggestions({
      timezone,
      notes: input.notes?.trim().slice(0, 400) || undefined,
      kitchenRules: kitchenRules || undefined,
      includeBreakfast: input.includeBreakfast !== false,
      includeLunch: input.includeLunch !== false,
      includeDinner: input.includeDinner !== false,
      favoriteTitles: favoriteTitlesFromIdeas(ideasData.ideas ?? []),
      recentDinners: pickerCtx.recentDinners ?? [],
      existingDays,
    })

    if (!plan) {
      return {
        success: false,
        error: isOpenAiConfigured()
          ? 'Could not line up ideas — try again in a moment.'
          : AI_NOTICE_MESSAGES.off,
      }
    }

    return { success: true, plan: lockSpecialMeals(plan, weekData.days) }
  } catch (error) {
    console.error('runWeekMealSuggest error:', error)
    return { success: false, error: 'Something went wrong. Try again.' }
  }
}

export async function refineWeekMealSuggest(input: {
  days: WeekMealDaySuggestion[]
  change: string
  earlierRequests: string[]
  include: { breakfast: boolean; lunch: boolean; dinner: boolean }
}): Promise<{ success: boolean; plan?: WeekMealSuggestPlan; error?: string }> {
  const change = input.change.trim().slice(0, 200)
  if (!change) return { success: false, error: 'Say what to change.' }

  try {
    const { canUse, supabase, userId, familyId } = await requireWeekSuggestAccess()
    if (!canUse) return { success: false, error: UPGRADE_MESSAGE }

    const gate = await consumeAiCredits(supabase, { userId, familyId, cost: AI_CREDIT_COST.weekRefine })
    if (!gate.ok) return { success: false, error: gate.message }

    const kitchenRules = await getHouseholdKitchenRules(supabase, familyId)
    const plan = await refineWeekMealSuggestions({
      days: input.days.slice(0, 7),
      change,
      earlierRequests: input.earlierRequests.map((r) => r.slice(0, 400)).slice(-4),
      include: input.include,
      kitchenRules: kitchenRules || undefined,
    })
    if (!plan) return { success: false, error: 'Couldn’t update the plan — try again.' }
    const weekData = await getCachedWeekMealsData()
    return { success: true, plan: lockSpecialMeals(plan, weekData.days) }
  } catch (error) {
    console.error('refineWeekMealSuggest error:', error)
    return { success: false, error: 'Something went wrong. Try again.' }
  }
}

export async function saveWeekMealSuggestions(
  days: WeekMealDaySuggestion[],
  include: { breakfast: boolean; lunch: boolean; dinner: boolean } = {
    breakfast: true,
    lunch: true,
    dinner: true,
  }
): Promise<{ success: boolean; saved: number; failed?: number; error?: string }> {
  try {
    const { canUse } = await requireWeekSuggestAccess()
    if (!canUse) {
      return { success: false, saved: 0, error: UPGRADE_MESSAGE }
    }

    // Meals that weren't planned this time are left untouched (undefined), never cleared.
    const pick = (on: boolean, title: string | null) => (on && title?.trim() ? title.trim() : undefined)
    const payload = days
      .map((d) => ({
        planDate: d.planDate,
        breakfast: pick(include.breakfast, d.breakfast),
        lunch: pick(include.lunch, d.lunch),
        dinner: pick(include.dinner, d.dinner),
      }))
      .filter((d) => d.breakfast || d.lunch || d.dinner)

    if (payload.length === 0) {
      return { success: false, saved: 0, error: 'Pick at least one day with a meal.' }
    }

    return applyWeekMealSuggestions(payload)
  } catch (error) {
    console.error('saveWeekMealSuggestions error:', error)
    return { success: false, saved: 0, error: 'Could not save.' }
  }
}
