import { jsonSchemaFormat, openai, OPENAI_MODEL, OPENAI_REASONING_EFFORT } from '@/lib/ai'
import { cleanMealTitleList, kitchenRulesPromptBlock, MEAL_TITLE_RULES } from '@/lib/meal-ai-shared'
import type { MealSlot } from '@/lib/meal-slots'

export const MEAL_QUICK_SUGGEST_COUNT = 3

/**
 * Suggest AI — meal titles only (step 1).
 * Recipe / walk-through steps live in dinner-helper-ai.ts (step 2).
 */

export type MealTitleSuggestInput = {
  purpose: 'tonight' | 'quick'
  /** Defaults to dinner. */
  slot?: MealSlot
  /** Ingredients already at home — build meals around these. */
  haveIngredients?: string[]
  favoriteTitles: string[]
  recentDinners: string[]
  notes?: string
  /** Always-on household rules from Settings. */
  kitchenRules?: string
  count?: number
  excludeTitles?: string[]
  eventCountTonight?: number
  isBusyTonight?: boolean
}

const SUGGEST_SYSTEM_PROMPT = `You suggest meal titles for a home kitchen display — never recipes or cooking steps.

${MEAL_TITLE_RULES}

Rules:
- Personalize to favorites, recent meals, and notes when provided.
- Only suggest food that fits the requested meal (breakfast, lunch, dinner, or snack).
- Do not repeat recent meals unless notes ask for repeats.
- Fresh variety each run — avoid the same generic list every time.
- Titles only — 2–5 words, title case.

Return ONLY valid JSON: { "ideas": ["Title One", "Title Two"] }`

const IDEAS_FORMAT = jsonSchemaFormat('meal_ideas', {
  type: 'object',
  properties: {
    ideas: { type: 'array', items: { type: 'string' } },
  },
  required: ['ideas'],
  additionalProperties: false,
})

const SLOT_GUIDANCE: Record<MealSlot, string> = {
  breakfast: 'Breakfast ideas — realistic for a weekday morning at home.',
  lunch: 'Lunch ideas — light, packable, or leftover-friendly when it fits.',
  dinner: '',
  snack: 'Snack ideas — simple, minimal prep, not full meals.',
}

function buildSuggestUserPrompt(input: MealTitleSuggestInput): string {
  const count = input.count ?? MEAL_QUICK_SUGGEST_COUNT
  const slot = input.slot ?? 'dinner'
  const isDinner = slot === 'dinner'
  const favorites =
    input.favoriteTitles.length > 0
      ? `Favorites:\n${input.favoriteTitles.map((t) => `- ${t}`).join('\n')}`
      : 'Favorites: none saved yet.'

  const recent =
    input.recentDinners.length > 0
      ? `Recent ${slot}s (avoid repeating):\n${input.recentDinners.map((t) => `- ${t}`).join('\n')}`
      : `Recent ${slot}s: none logged.`

  const exclude =
    (input.excludeTitles?.length ?? 0) > 0
      ? `Do not suggest these (user wants fresh options):\n${input.excludeTitles!.map((t) => `- ${t}`).join('\n')}\n`
      : ''

  const notes = input.notes?.trim()
    ? `User preference — follow closely:\n${input.notes.trim()}`
    : 'Notes: none — balanced variety for this home.'
  const alwaysOn = kitchenRulesPromptBlock(input.kitchenRules)

  const schedule = !isDinner
    ? SLOT_GUIDANCE[slot]
    : input.isBusyTonight || (input.eventCountTonight ?? 0) >= 3
      ? 'Tonight is busy on the calendar — favor faster meals.'
      : (input.eventCountTonight ?? 0) > 0
        ? `Tonight has ${input.eventCountTonight} calendar event(s) — keep dinner practical.`
        : input.purpose === 'tonight'
          ? 'Tonight looks open on the calendar.'
          : 'Pick practical weeknight dinners for this home.'

  const have =
    (input.haveIngredients?.length ?? 0) > 0
      ? `Ingredients already at home — build each meal mainly from these, needing few extra purchases:\n${input.haveIngredients!.map((t) => `- ${t}`).join('\n')}\n\n`
      : ''

  return `Suggest exactly ${count} different ${slot} titles.
${schedule}

${have}${exclude}${favorites}

${recent}

${alwaysOn ? `${alwaysOn}\n\n` : ''}${notes}

Return exactly ${count} titles — varied, specific to this household, not a generic list.

JSON: { "ideas": [] }`
}

export async function generateMealTitleIdeas(
  input: MealTitleSuggestInput
): Promise<string[] | null> {
  if (!openai) return null

  const count = input.count ?? MEAL_QUICK_SUGGEST_COUNT

  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: SUGGEST_SYSTEM_PROMPT },
        { role: 'user', content: buildSuggestUserPrompt(input) },
      ],
      reasoning_effort: OPENAI_REASONING_EFFORT,
      max_completion_tokens: 1500,
      response_format: IDEAS_FORMAT,
    })

    const raw = completion.choices[0]?.message?.content
    if (!raw) return null

    const parsed = JSON.parse(raw) as { ideas?: unknown[] }
    const ideas = cleanMealTitleList(
      (parsed.ideas ?? []).map((i) => String(i)),
      count
    )

    return ideas.length > 0 ? ideas : null
  } catch (error) {
    console.error('generateMealTitleIdeas:', error)
    return null
  }
}
