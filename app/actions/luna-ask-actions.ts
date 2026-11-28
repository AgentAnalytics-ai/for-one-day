'use server'

import { AI_CREDIT_COST, checkAiCredits, consumeAiCredits, type AiNotice } from '@/lib/ai-usage'
import { getHouseholdKitchenRules } from '@/app/actions/household-actions'
import { resolveFamilyId } from '@/lib/household'
import { toHouseholdDateKey } from '@/lib/household-dates'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'
import { understandAsk, type LunaAskContext, type LunaUnderstanding } from '@/lib/luna-ask-ai'
import { emptyDayMeals, isMealSlot, MEAL_SLOTS } from '@/lib/meal-slots'
import { createClient } from '@/lib/supabase/server'

export type LunaAskResult =
  | ({ success: true } & LunaUnderstanding)
  /** `fallback`: Luna isn't available — the wall routes on-device instead. */
  | { success: false; fallback: boolean; notice?: AiNotice; error: string }

function safeContext(
  context: Omit<LunaAskContext, 'todayKey' | 'kitchenRules'>,
  todayKey: string,
  kitchenRules: string
): LunaAskContext {
  const todayMeals = emptyDayMeals()
  for (const slot of MEAL_SLOTS) {
    const title = context?.todayMeals?.[slot]
    todayMeals[slot] = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : null
  }
  return {
    todayKey,
    currentSlot: isMealSlot(context?.currentSlot) ? context.currentSlot : 'dinner',
    todayMeals,
    kitchenRules: kitchenRules || undefined,
  }
}

/**
 * Luna reads the ask line first. Understanding is free while the household has credits left;
 * a written answer spends one. Planning steps it hands off to charge for themselves.
 */
export async function askLuna(text: string, context: Omit<LunaAskContext, 'todayKey'>): Promise<LunaAskResult> {
  const asked = text.trim()
  if (!asked) return { success: false, fallback: false, error: 'Ask Luna something.' }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { success: false, fallback: false, error: 'Sign in to ask.' }

    const familyId = await resolveFamilyId(supabase, user.id)
    if (!familyId) return { success: false, fallback: false, error: 'No household found.' }

    const gate = await checkAiCredits(supabase, { userId: user.id, familyId, cost: AI_CREDIT_COST.kitchenAnswer })
    if (!gate.ok) return { success: false, fallback: true, notice: gate.notice, error: gate.message }

    const [timezone, kitchenRules] = await Promise.all([
      resolveHouseholdTimezone(supabase, familyId),
      getHouseholdKitchenRules(supabase, familyId),
    ])
    const todayKey = toHouseholdDateKey(new Date(), timezone)
    const understood = await understandAsk(asked, safeContext(context, todayKey, kitchenRules))
    if (!understood) return { success: false, fallback: true, error: 'Luna couldn’t read that — try again.' }

    if (understood.action === 'answer') {
      const spent = await consumeAiCredits(supabase, {
        userId: user.id,
        familyId,
        cost: AI_CREDIT_COST.kitchenAnswer,
      })
      if (!spent.ok) return { success: false, fallback: false, notice: spent.notice, error: spent.message }
    }

    return { success: true, ...understood }
  } catch (error) {
    console.error('askLuna error:', error)
    return { success: false, fallback: true, error: 'Luna couldn’t read that — try again.' }
  }
}
