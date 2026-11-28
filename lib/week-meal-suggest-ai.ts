/**
 * Suggest AI (step 1) — full-week meal plan titles.
 * Per-meal title chips use lib/meal-suggest-ai.ts; recipe steps use dinner-helper-ai.ts.
 */
import { jsonSchemaFormat, openai, OPENAI_MODEL, OPENAI_REASONING_EFFORT } from '@/lib/ai'
import {
  cleanMealTitleList,
  kitchenRulesPromptBlock,
  MEAL_TITLE_RULES,
  normalizeMealTitle,
} from '@/lib/meal-ai-shared'

export type WeekMealDaySuggestion = {
  planDate: string
  weekday: string
  breakfast: string | null
  lunch: string | null
  dinner: string | null
}

export type WeekMealSuggestPlan = {
  days: WeekMealDaySuggestion[]
}

export type WeekMealSuggestInput = {
  timezone: string
  notes?: string
  /** Always-on household rules from Settings. */
  kitchenRules?: string
  includeBreakfast: boolean
  includeLunch: boolean
  includeDinner: boolean
  favoriteTitles: string[]
  recentDinners: string[]
  existingDays: Array<{
    planDate: string
    weekday: string
    breakfast: string | null
    lunch: string | null
    dinner: string | null
    eventCount: number
    isBusy: boolean
  }>
}

const SYSTEM_PROMPT = `You suggest a household meal plan for the next 7 days, starting today.

${MEAL_TITLE_RULES}

The household's request is the top priority — treat it as hard rules:
- Diet rules ("only seafood", "vegetarian", "no pork", "keto", allergies) apply to EVERY meal you return —
  breakfast, lunch, and dinner — and override favorites, recent meals, and meals already planned.
- An already-planned meal that breaks the request gets replaced; otherwise keep it.
- Before answering, check every title against the request and fix any that break it.

Planning rules:
- Prefer favorites only when they fit the request — rotate them, do not repeat the same dinner twice in one week.
- Meal prep / batch cooking notes: pick meals that hold 4–5 days in the fridge and share ingredients;
  repeating the same prepped meal across 2–3 days is expected, so repeats are fine then.
- Only fill the meals listed under "Suggest"; return null for the others.
- Do not repeat dinners from the recent list below unless notes ask for it.
- Busy days (many calendar events): simpler dinners (sheet pan, tacos, pasta, slow cooker).
- Breakfast: quick weekday ideas (oatmeal, eggs, yogurt, toast).
- Lunch: packable or leftover-friendly when possible.
- Return exactly one entry per day in the input, same planDate order.

Return ONLY valid JSON. No markdown.`

const WEEK_PLAN_FORMAT = jsonSchemaFormat('week_meal_plan', {
  type: 'object',
  properties: {
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          planDate: { type: 'string' },
          weekday: { type: 'string' },
          breakfast: { type: ['string', 'null'] },
          lunch: { type: ['string', 'null'] },
          dinner: { type: ['string', 'null'] },
        },
        required: ['planDate', 'weekday', 'breakfast', 'lunch', 'dinner'],
        additionalProperties: false,
      },
    },
  },
  required: ['days'],
  additionalProperties: false,
})

function buildUserPrompt(input: WeekMealSuggestInput): string {
  const flags = [
    input.includeBreakfast ? 'breakfast' : null,
    input.includeLunch ? 'lunch' : null,
    input.includeDinner ? 'dinner' : null,
  ].filter(Boolean)

  const daysBlock = input.existingDays
    .map((d) => {
      const parts = [
        `${d.weekday} (${d.planDate})`,
        d.isBusy ? 'busy day' : `${d.eventCount} events`,
      ]
      if (d.breakfast) parts.push(`breakfast planned: ${d.breakfast}`)
      if (d.lunch) parts.push(`lunch planned: ${d.lunch}`)
      if (d.dinner) parts.push(`dinner planned: ${d.dinner}`)
      return `- ${parts.join(' · ')}`
    })
    .join('\n')

  const favorites =
    input.favoriteTitles.length > 0
      ? `Household favorites:\n${input.favoriteTitles.map((t) => `- ${t}`).join('\n')}`
      : 'Household favorites: none saved yet.'

  const recent =
    input.recentDinners.length > 0
      ? `Recent dinners (avoid repeating unless notes say otherwise):\n${input.recentDinners.map((t) => `- ${t}`).join('\n')}`
      : 'Recent dinners: none logged recently.'

  const alwaysOn = kitchenRulesPromptBlock(input.kitchenRules)
  const request = input.notes?.trim()
    ? `Household request (hard rules — every meal must follow this):\n${input.notes.trim()}`
    : 'Household request: none — balanced variety for a typical family week.'

  return `${alwaysOn ? `${alwaysOn}\n\n` : ''}${request}

Timezone: ${input.timezone}
Suggest: ${flags.join(', ')}

${favorites}

${recent}

Days to plan:
${daysBlock}

JSON:
{
  "days": [
    {
      "planDate": "YYYY-MM-DD",
      "weekday": "Mon",
      "breakfast": "Title Or Null",
      "lunch": "Title Or Null",
      "dinner": "Title Or Null"
    }
  ]
}`
}

function normalizeDay(
  raw: WeekMealDaySuggestion,
  input: WeekMealSuggestInput
): WeekMealDaySuggestion | null {
  const existing = input.existingDays.find((d) => d.planDate === raw.planDate)
  if (!existing) return null

  const title = (v: unknown) => {
    if (v == null || v === '') return null
    const t = normalizeMealTitle(String(v))
    return t || null
  }

  return {
    planDate: raw.planDate,
    weekday: existing.weekday,
    breakfast: input.includeBreakfast ? title(raw.breakfast) : existing.breakfast,
    lunch: input.includeLunch ? title(raw.lunch) : existing.lunch,
    dinner: input.includeDinner ? title(raw.dinner) ?? existing.dinner : existing.dinner,
  }
}

export async function generateWeekMealSuggestions(
  input: WeekMealSuggestInput
): Promise<WeekMealSuggestPlan | null> {
  if (!openai) return null
  if (!input.includeBreakfast && !input.includeLunch && !input.includeDinner) {
    return null
  }

  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(input) },
      ],
      reasoning_effort: OPENAI_REASONING_EFFORT,
      max_completion_tokens: 4000,
      response_format: WEEK_PLAN_FORMAT,
    })

    const raw = completion.choices[0]?.message?.content
    if (!raw) return null

    const parsed = JSON.parse(raw) as WeekMealSuggestPlan
    const days = (parsed.days ?? [])
      .map((d) => normalizeDay(d, input))
      .filter((d): d is WeekMealDaySuggestion => Boolean(d))

    if (days.length !== input.existingDays.length) return null

    for (const day of days) {
      if (!day.dinner && input.includeDinner) return null
    }

    return { days }
  } catch (error) {
    console.error('generateWeekMealSuggestions:', error)
    return null
  }
}

const REFINE_SYSTEM_PROMPT = `You edit a household's 7-day meal plan after they ask for a change.

${MEAL_TITLE_RULES}

Rules:
- Earlier requests are still hard rules unless the new change overrides them.
- Change only what the new request asks for; copy every other title exactly.
- "Make it all X" means every meal you return must fit X — replace the ones that don't.
- Only fill the meals listed under "Meals"; return null for the others.
- Return exactly one entry per day, same planDate order. JSON only.`

export async function refineWeekMealSuggestions(input: {
  days: WeekMealDaySuggestion[]
  change: string
  earlierRequests: string[]
  include: { breakfast: boolean; lunch: boolean; dinner: boolean }
  kitchenRules?: string
}): Promise<WeekMealSuggestPlan | null> {
  if (!openai || input.days.length === 0) return null
  const slots = (['breakfast', 'lunch', 'dinner'] as const).filter((s) => input.include[s])
  const current = input.days
    .map((d) => `- ${d.weekday} (${d.planDate}): ${slots.map((s) => `${s}: ${d[s] ?? '—'}`).join(' · ')}`)
    .join('\n')
  const earlier = input.earlierRequests.filter(Boolean)
  const alwaysOn = kitchenRulesPromptBlock(input.kitchenRules)

  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: REFINE_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `${alwaysOn ? `${alwaysOn}\n\n` : ''}${earlier.length ? `Earlier requests (still rules):\n${earlier.map((r) => `- ${r}`).join('\n')}\n\n` : ''}New change:\n${input.change.trim()}

Meals: ${slots.join(', ')}

Current plan:
${current}`,
        },
      ],
      reasoning_effort: OPENAI_REASONING_EFFORT,
      max_completion_tokens: 4000,
      response_format: WEEK_PLAN_FORMAT,
    })

    const raw = completion.choices[0]?.message?.content
    if (!raw) return null
    const parsed = JSON.parse(raw) as WeekMealSuggestPlan
    const byDate = new Map((parsed.days ?? []).map((d) => [d.planDate, d]))
    const title = (v: unknown) => (v == null || v === '' ? null : normalizeMealTitle(String(v)) || null)

    const days = input.days.map((d) => {
      const next = byDate.get(d.planDate)
      if (!next) return d
      return {
        ...d,
        breakfast: input.include.breakfast ? title(next.breakfast) ?? d.breakfast : d.breakfast,
        lunch: input.include.lunch ? title(next.lunch) ?? d.lunch : d.lunch,
        dinner: input.include.dinner ? title(next.dinner) ?? d.dinner : d.dinner,
      }
    })
    return { days }
  } catch (error) {
    console.error('refineWeekMealSuggestions:', error)
    return null
  }
}

export function favoriteTitlesFromIdeas(ideas: Array<{ title: string }>): string[] {
  return cleanMealTitleList(ideas.map((i) => i.title))
}
