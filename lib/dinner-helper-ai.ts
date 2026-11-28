import { jsonSchemaFormat, openai, OPENAI_MODEL, OPENAI_REASONING_EFFORT } from '@/lib/ai'
import { stripStepPrefix } from '@/lib/dinner-helper-format'
import { normalizeMealTitle } from '@/lib/meal-ai-shared'
import {
  buildGroundingFactsBlock,
  filterShoppingSuggestions,
  isStepGrounded,
  minutesUntilServe,
  type DinnerWalkContext,
} from '@/lib/dinner-helper-grounding'

/**
 * Recipe AI (step 2) — timed walk-through steps for a chosen meal.
 * Meal title ideas use lib/meal-suggest-ai.ts (step 1).
 */
export type DinnerHelperWalkStep = {
  time: string | null
  text: string
  phase: 'now' | 'prep' | 'cook' | 'serve'
}

export type DinnerHelperPlan = {
  mealTitle: string
  steps: DinnerHelperWalkStep[]
  shoppingSuggestions: string[]
  /** @deprecated Legacy — flattened into steps when present */
  rightNow?: string[]
  timeline?: Array<{ label: string; step: string }>
  cookSteps?: string[]
}

const VALID_PHASES = new Set<DinnerHelperWalkStep['phase']>([
  'now',
  'prep',
  'cook',
  'serve',
])

const MIN_STEPS = 4

const SYSTEM_PROMPT = `You write a tap-through dinner plan for tonight — one short action per step.

Rules:
- Follow GROUNDING FACTS exactly. If facts say NO freezer/delegation/pantry, those steps must not appear.
- Each step: one imperative action, 6–12 words, no numbering in text.
- Phases: now | prep | cook | serve. Optional realistic times on cook/serve (12-hour).
- shoppingSuggestions: only items not already on their shopping list — empty array if none.
- Calm and direct — not a recipe blog.
- Vary wording each run — specific to this meal and timing, not a generic template.

Examples (grounding):
- Meal "Spaghetti", no notes → prep/cook/serve only; no texting, no freezer.
- Meal "Tacos", notes "Sara starts rice, one GF" → include Sara step + GF step; nothing else invented.

Return ONLY valid JSON. No markdown.`

const DINNER_PLAN_FORMAT = jsonSchemaFormat('dinner_plan', {
  type: 'object',
  properties: {
    mealTitle: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          time: { type: ['string', 'null'] },
          text: { type: 'string' },
          phase: { type: 'string', enum: ['now', 'prep', 'cook', 'serve'] },
        },
        required: ['time', 'text', 'phase'],
        additionalProperties: false,
      },
    },
    shoppingSuggestions: { type: 'array', items: { type: 'string' } },
  },
  required: ['mealTitle', 'steps', 'shoppingSuggestions'],
  additionalProperties: false,
})

function normalizeSteps(
  parsed: DinnerHelperPlan & {
    rightNow?: string[]
    timeline?: Array<{ label: string; step: string }>
  }
): DinnerHelperWalkStep[] {
  let steps: DinnerHelperWalkStep[] = (parsed.steps ?? [])
    .filter((s) => s?.text)
    .map((s) => ({
      time: s.time ? String(s.time).trim() : null,
      text: stripStepPrefix(String(s.text)),
      phase: VALID_PHASES.has(s.phase) ? s.phase : 'cook',
    }))
    .slice(0, 14)

  if (steps.length === 0 && Array.isArray(parsed.rightNow)) {
    steps = (parsed.rightNow ?? []).map((text) => ({
      time: null,
      text: stripStepPrefix(String(text)),
      phase: 'now' as const,
    }))
    for (const row of parsed.timeline ?? []) {
      if (!row?.step) continue
      steps.push({
        time: String(row.label || '').trim() || null,
        text: stripStepPrefix(String(row.step)),
        phase: 'cook',
      })
    }
  }

  return steps
}

function buildUserPrompt(
  ctx: DinnerWalkContext,
  mealHint: string,
  extra?: string,
  recentDinners: string[] = []
): string {
  const groundingBlock = buildGroundingFactsBlock(ctx)
  const recentBlock =
    recentDinners.length > 0
      ? `Recent household dinners (for variety — do not repeat their exact step patterns):\n${recentDinners.map((t) => `- ${t}`).join('\n')}\n`
      : ''
  return `${extra ? `${extra}\n\n` : ''}Timezone: ${ctx.timezone}
Now: ${ctx.nowLabel}
Dinner on the table: ${ctx.servingTime}

Meal: ${mealHint}

${recentBlock}GROUNDING FACTS:
${groundingBlock}

Fresh run — write steps specific to "${mealHint}" tonight, not a generic copy-paste plan.

JSON:
{
  "mealTitle": "short title case name",
  "steps": [
    { "time": null, "text": "one grounded action", "phase": "prep" },
    { "time": "5:30 PM", "text": "one grounded action", "phase": "cook" }
  ],
  "shoppingSuggestions": []
}`
}

async function callDinnerPlan(
  userContent: string
): Promise<(DinnerHelperPlan & { rightNow?: string[]; timeline?: Array<{ label: string; step: string }> }) | null> {
  if (!openai) return null

  const completion = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userContent },
    ],
    reasoning_effort: OPENAI_REASONING_EFFORT,
    max_completion_tokens: 3000,
    response_format: DINNER_PLAN_FORMAT,
  })

  const raw = completion.choices[0]?.message?.content
  if (!raw) return null
  return JSON.parse(raw)
}

export async function generateDinnerHelperPlan(params: {
  mealHint: string
  notes?: string
  servingTime?: string
  nowLabel: string
  timezone: string
  cookName?: string | null
  householdNames?: string[]
  shoppingOnList?: string[]
  recentDinners?: string[]
  now?: Date
}): Promise<DinnerHelperPlan | null> {
  if (!openai) return null

  const mealHint = params.mealHint.trim() || 'Dinner tonight'
  const notes = params.notes?.trim() ?? ''
  const servingTime = params.servingTime?.trim() || '6:00 PM'
  const householdNames = (params.householdNames ?? []).filter(Boolean)
  const shoppingOnList = (params.shoppingOnList ?? []).filter(Boolean)
  const recentDinners = (params.recentDinners ?? []).filter(Boolean).slice(0, 8)
  const now = params.now ?? new Date()

  const ctx: DinnerWalkContext = {
    mealHint,
    notes,
    servingTime,
    nowLabel: params.nowLabel,
    timezone: params.timezone,
    cookName: params.cookName ?? null,
    householdNames,
    shoppingOnList,
    minutesUntilServe: minutesUntilServe(now, servingTime, params.timezone),
  }

  const grounding = { notes, householdNames }

  try {
    let parsed = await callDinnerPlan(buildUserPrompt(ctx, mealHint, undefined, recentDinners))
    if (!parsed?.mealTitle) return null

    let steps = normalizeSteps(parsed).filter((s) => isStepGrounded(s.text, grounding))

    if (steps.length < MIN_STEPS) {
      parsed = await callDinnerPlan(
        buildUserPrompt(
          ctx,
          mealHint,
          'Previous draft had steps removed for breaking grounding rules. Write 6–10 cook steps for this meal only — no freezer, no texting, no pantry unless notes allow.',
          recentDinners
        )
      )
      if (!parsed?.mealTitle) return null
      steps = normalizeSteps(parsed).filter((s) => isStepGrounded(s.text, grounding))
    }

    if (steps.length < MIN_STEPS) return null

    const shoppingSuggestions = filterShoppingSuggestions(
      (parsed.shoppingSuggestions ?? []).map(String).filter(Boolean).slice(0, 12),
      shoppingOnList
    )

    return {
      mealTitle: normalizeMealTitle(String(parsed.mealTitle)),
      steps,
      shoppingSuggestions,
    }
  } catch (error) {
    console.error('generateDinnerHelperPlan:', error)
    return null
  }
}
