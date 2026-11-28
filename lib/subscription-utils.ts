/**
 * 💳 Subscription status for the signed-in user
 */

import { createClient } from '@/lib/supabase/server'
import { getHouseholdEntitlement, householdPlanIsActive } from '@/lib/household-billing'

export interface SubscriptionStatus {
  plan: 'free' | 'pro' | 'lifetime'
  isActive: boolean
  accessSource: 'none' | 'lifetime' | 'stripe' | 'founder_referral'
  accessEndsAt: string | null
}

/**
 * Get user's effective subscription status (profile, Stripe, referral, household)
 */
export async function getUserSubscriptionStatus(userId: string): Promise<SubscriptionStatus> {
  const supabase = await createClient()
  
  // Get user profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('plan')
    .eq('user_id', userId)
    .single()

  // Get paid subscription (if any)
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, current_period_end')
    .eq('user_id', userId)
    .in('status', ['active', 'trialing'])
    .order('current_period_end', { ascending: false })
    .limit(1)
    .single()

  // Get active founder referral grant (if any)
  const { data: referralEntitlement } = await supabase
    .from('referral_entitlements')
    .select('ends_at')
    .eq('user_id', userId)
    .eq('grant_type', 'founder_referral')
    .eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
    .order('ends_at', { ascending: false })
    .limit(1)
    .single()

  const household = await getHouseholdEntitlement(supabase, userId)
  const householdActive = household ? householdPlanIsActive(household) : false

  const storedPlan = (profile?.plan || 'free') as 'free' | 'pro' | 'lifetime'
  const hasLifetimeAccess = storedPlan === 'lifetime' || household?.plan === 'lifetime'
  const hasHouseholdPro = householdActive && household?.plan === 'pro'
  const hasStripeAccess =
    subscription?.status === 'active' || subscription?.status === 'trialing'
  const hasReferralAccess = Boolean(referralEntitlement?.ends_at)
  const hasLegacyProfilePro = storedPlan === 'pro'

  const isActive =
    hasLifetimeAccess ||
    hasHouseholdPro ||
    hasStripeAccess ||
    hasReferralAccess ||
    hasLegacyProfilePro

  const effectivePlan: 'free' | 'pro' | 'lifetime' = hasLifetimeAccess
    ? 'lifetime'
    : isActive
      ? 'pro'
      : 'free'

  let accessSource: SubscriptionStatus['accessSource'] = 'none'
  if (hasLifetimeAccess) accessSource = 'lifetime'
  else if (hasHouseholdPro) accessSource = 'stripe'
  else if (hasStripeAccess || hasLegacyProfilePro) accessSource = 'stripe'
  else if (hasReferralAccess) accessSource = 'founder_referral'

  const accessEndsAt =
    accessSource === 'founder_referral'
      ? referralEntitlement?.ends_at ?? null
      : hasHouseholdPro
        ? household?.current_period_end ?? null
        : accessSource === 'stripe'
          ? subscription?.current_period_end ?? null
          : null

  return {
    plan: effectivePlan,
    isActive,
    accessSource,
    accessEndsAt,
  }
}
