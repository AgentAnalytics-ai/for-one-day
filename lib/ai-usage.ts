import type { SupabaseClient } from '@supabase/supabase-js'
import { isOpenAiConfigured } from '@/lib/ai'
import { householdHasSharedPlan } from '@/lib/household'
import { toHouseholdDateKey } from '@/lib/household-dates'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'

/** Daily AI credits per household (resets at household-local midnight). */
export const AI_DAILY_CREDITS = {
  free: 5,
  pro: 40,
} as const

/** A full week plan is a much larger request than three quick ideas. */
export const AI_CREDIT_COST = {
  quickIdeas: 1,
  groceries: 1,
  dinnerHelper: 1,
  kitchenAnswer: 1,
  weekPlan: 3,
  /** Editing a plan already on screen is a smaller ask than lining one up. */
  weekRefine: 1,
} as const

export type AiNotice = 'off' | 'limit'

export type AiGate = { ok: true } | { ok: false; notice: AiNotice; message: string }

export const AI_NOTICE_MESSAGES: Record<AiNotice, string> = {
  off: 'AI ideas are off right now.',
  limit: 'You’ve used today’s AI ideas — fresh ones tomorrow.',
}

const OFF_GATE: AiGate = { ok: false, notice: 'off', message: AI_NOTICE_MESSAGES.off }

/** Local testing only — ignored in production builds. */
function unlimitedForDev(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.AI_UNLIMITED_CREDITS === 'true'
}

async function householdBudget(supabase: SupabaseClient, userId: string, familyId: string) {
  const [isPro, timezone] = await Promise.all([
    householdHasSharedPlan(supabase, userId),
    resolveHouseholdTimezone(supabase, familyId),
  ])
  return {
    day: toHouseholdDateKey(new Date(), timezone),
    limit: isPro ? AI_DAILY_CREDITS.pro : AI_DAILY_CREDITS.free,
  }
}

function aiConfigured(): boolean {
  if (isOpenAiConfigured()) return true
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[ai] OPENAI_API_KEY missing or placeholder — add a real key to .env.local')
  }
  return false
}

/** Read-only: is there room for `cost` more credits today? Nothing is spent. */
export async function checkAiCredits(
  supabase: SupabaseClient,
  input: { userId: string; familyId: string; cost?: number }
): Promise<AiGate> {
  if (!aiConfigured()) return OFF_GATE
  if (unlimitedForDev()) return { ok: true }
  const { day, limit } = await householdBudget(supabase, input.userId, input.familyId)

  const { data, error } = await supabase
    .from('ai_usage_daily')
    .select('credits_used')
    .eq('family_id', input.familyId)
    .eq('usage_date', day)
    .maybeSingle()

  if (error) {
    console.error('[ai] ai_usage_daily read failed (is migration 014 applied?):', error.message)
    return OFF_GATE
  }
  const used = Number(data?.credits_used ?? 0)
  if (used + (input.cost ?? 1) > limit) {
    return { ok: false, notice: 'limit', message: AI_NOTICE_MESSAGES.limit }
  }
  return { ok: true }
}

/**
 * Checks the key and spends household credits before any OpenAI call.
 * Fails closed: if the usage table is missing or errors, AI is skipped.
 */
export async function consumeAiCredits(
  supabase: SupabaseClient,
  input: { userId: string; familyId: string; cost?: number }
): Promise<AiGate> {
  if (!aiConfigured()) return OFF_GATE
  if (unlimitedForDev()) return { ok: true }
  const { day, limit } = await householdBudget(supabase, input.userId, input.familyId)

  const { data, error } = await supabase.rpc('consume_ai_credit', {
    p_family_id: input.familyId,
    p_day: day,
    p_limit: limit,
    p_cost: input.cost ?? 1,
  })

  if (error) {
    console.error('[ai] consume_ai_credit failed (is migration 014 applied?):', error.message)
    return { ok: false, notice: 'off', message: AI_NOTICE_MESSAGES.off }
  }

  if (data !== true) {
    return { ok: false, notice: 'limit', message: AI_NOTICE_MESSAGES.limit }
  }

  return { ok: true }
}
