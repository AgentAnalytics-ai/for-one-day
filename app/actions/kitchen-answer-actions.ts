'use server'

import { AI_CREDIT_COST, consumeAiCredits, type AiNotice } from '@/lib/ai-usage'
import { resolveFamilyId } from '@/lib/household'
import { generateKitchenAnswer, type KitchenAnswer } from '@/lib/kitchen-answer-ai'
import { createClient } from '@/lib/supabase/server'

export type KitchenAnswerResult =
  | ({ success: true } & KitchenAnswer)
  | { success: false; notice?: AiNotice; error: string }

export async function askKitchenQuestion(question: string): Promise<KitchenAnswerResult> {
  const asked = question.trim()
  if (!asked) return { success: false, error: 'Ask a kitchen question.' }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { success: false, error: 'Sign in to ask.' }

    const familyId = await resolveFamilyId(supabase, user.id)
    if (!familyId) return { success: false, error: 'No household found.' }

    const gate = await consumeAiCredits(supabase, {
      userId: user.id,
      familyId,
      cost: AI_CREDIT_COST.kitchenAnswer,
    })
    if (!gate.ok) return { success: false, notice: gate.notice, error: gate.message }

    const answer = await generateKitchenAnswer(asked)
    if (!answer) return { success: false, error: 'Couldn’t answer that right now — try again.' }
    return { success: true, ...answer }
  } catch (error) {
    console.error('askKitchenQuestion error:', error)
    return { success: false, error: 'Couldn’t answer that right now — try again.' }
  }
}
