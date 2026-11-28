'use server'

import { getTodayScheduleGlance } from '@/app/actions/calendar-actions'
import { getHouseholdKitchenRules } from '@/app/actions/household-actions'
import { getMealPickerContext } from '@/app/actions/meal-picker-actions'
import { AI_CREDIT_COST, consumeAiCredits, type AiNotice } from '@/lib/ai-usage'
import {
  generateMealTitleIdeas,
  MEAL_QUICK_SUGGEST_COUNT,
} from '@/lib/meal-suggest-ai'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { isMealSlot, type MealSlot } from '@/lib/meal-slots'
import { splitItems } from '@/lib/today-intent'
import { createClient } from '@/lib/supabase/server'

const UPGRADE_MESSAGE = 'Meal ideas are included with Pro for your home.'
/** Bounds prompt size (and cost) for whatever gets typed or dictated. */
const MAX_INTENT_CHARS = 160

async function requireMealSuggestAccess() {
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

export type MealIdeasResult = {
  success: boolean
  ideas: string[]
  favorites: string[]
  source: 'ai' | 'rotation'
  /** Why AI was skipped, when it was. */
  notice?: AiNotice
  noticeMessage?: string
  error?: string
}

function rotationFallback(favorites: string[], recent: string[], count: number): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const title of [...favorites, ...recent]) {
    const key = title.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(title)
    if (out.length >= count) break
  }
  return out
}

export async function runQuickMealIdeas(input?: {
  excludeTitles?: string[]
  notes?: string
  slot?: MealSlot
  /** Ingredients at home, e.g. "chicken, rice, spinach". */
  ingredients?: string
  /** false → the household's usual meals only; no AI call, no credit. */
  useAi?: boolean
}): Promise<MealIdeasResult> {
  const requested = input?.slot
  const slot: MealSlot = isMealSlot(requested) ? requested : 'dinner'
  const haveIngredients = splitItems((input?.ingredients ?? '').slice(0, MAX_INTENT_CHARS))
  const notes = input?.notes?.trim().slice(0, MAX_INTENT_CHARS) || undefined
  const empty: MealIdeasResult = {
    success: true,
    ideas: [],
    favorites: [],
    source: 'rotation',
  }

  try {
    const { canUse, supabase, userId, familyId } = await requireMealSuggestAccess()
    if (!canUse) {
      return { ...empty, success: false, error: UPGRADE_MESSAGE }
    }

    const pickerCtx = await getMealPickerContext()

    if (!pickerCtx.success) {
      return { ...empty, success: false, error: pickerCtx.error ?? 'Could not load meals.' }
    }

    // Saved favorites are dinners; other meals personalize from their own history.
    const savedFavorites = slot === 'dinner' ? pickerCtx.favoriteTitles : []
    const favorites = savedFavorites.slice(0, MEAL_QUICK_SUGGEST_COUNT)
    const recent = pickerCtx.recentBySlot[slot]
    const exclude = (input?.excludeTitles ?? []).map((t) => t.trim()).filter(Boolean)
    // Usual meals don't answer "what can I make with this?", so no rotation fallback for ingredients.
    const fallback =
      haveIngredients.length > 0
        ? []
        : rotationFallback(
            favorites,
            recent.filter((t) => !exclude.some((e) => e.toLowerCase() === t.toLowerCase())),
            MEAL_QUICK_SUGGEST_COUNT
          )

    if (input?.useAi === false) {
      return { success: true, ideas: fallback, favorites, source: 'rotation' }
    }

    const gate = await consumeAiCredits(supabase, {
      userId,
      familyId,
      cost: AI_CREDIT_COST.quickIdeas,
    })
    if (!gate.ok) {
      return {
        success: true,
        ideas: fallback,
        favorites,
        source: 'rotation',
        notice: gate.notice,
        noticeMessage: gate.message,
      }
    }

    // Calendar busyness only shapes dinner ideas.
    const [todayCount, kitchenRules] = await Promise.all([
      slot === 'dinner' ? getTodayScheduleGlance().then((g) => g.todayCount) : Promise.resolve(0),
      getHouseholdKitchenRules(supabase, familyId),
    ])

    const ideas = await generateMealTitleIdeas({
      purpose: 'tonight',
      slot,
      haveIngredients,
      favoriteTitles: savedFavorites,
      recentDinners: recent,
      excludeTitles: exclude,
      notes,
      kitchenRules: kitchenRules || undefined,
      count: MEAL_QUICK_SUGGEST_COUNT,
      eventCountTonight: todayCount,
      isBusyTonight: todayCount >= 3,
    })

    if (!ideas || ideas.length === 0) {
      return {
        success: true,
        ideas: fallback,
        favorites,
        source: 'rotation',
      }
    }

    return {
      success: true,
      ideas: ideas.slice(0, MEAL_QUICK_SUGGEST_COUNT),
      favorites,
      source: 'ai',
    }
  } catch (error) {
    console.error('runQuickMealIdeas error:', error)
    return { ...empty, success: false, error: 'Could not load ideas.' }
  }
}

/** @deprecated Use runQuickMealIdeas */
export async function runTonightMealIdeas(input?: {
  excludeTitles?: string[]
}): Promise<MealIdeasResult> {
  return runQuickMealIdeas(input)
}
