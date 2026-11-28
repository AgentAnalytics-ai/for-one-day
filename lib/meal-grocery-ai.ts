import { jsonSchemaFormat, openai, OPENAI_MODEL, OPENAI_REASONING_EFFORT } from '@/lib/ai'

/**
 * Grocery AI (step 1.5) — ingredients to buy for a planned meal title.
 * Full recipe walk-through stays in dinner-helper-ai.ts (step 2).
 */

const SYSTEM_PROMPT = `You list grocery items a home cook likely needs to buy for ONE specific meal tonight.

Rules:
- Short item names (1–4 words): "corn tortillas", "sour cream", "ground beef".
- Only items not already on their shopping list.
- Skip pantry staples they almost certainly have (salt, oil, water) unless the meal is unusual.
- 3–8 items max. Empty array if nothing new is needed.
- No quantities unless helpful ("2 limes").

Return ONLY valid JSON: { "items": ["Item one", "Item two"] }`

const GROCERY_FORMAT = jsonSchemaFormat('meal_groceries', {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'string' } },
  },
  required: ['items'],
  additionalProperties: false,
})

export async function generateMealGroceryItems(params: {
  mealTitle: string
  shoppingOnList: string[]
}): Promise<string[]> {
  if (!openai) return []

  const mealTitle = params.mealTitle.trim()
  if (!mealTitle) return []

  const onList =
    params.shoppingOnList.length > 0
      ? `Already on their grocery list (do not repeat):\n${params.shoppingOnList.map((t) => `- ${t}`).join('\n')}`
      : 'Their grocery list is empty — suggest what they need to buy.'

  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      reasoning_effort: OPENAI_REASONING_EFFORT,
      max_completion_tokens: 1500,
      response_format: GROCERY_FORMAT,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Meal tonight: ${mealTitle}\n\n${onList}`,
        },
      ],
    })

    const raw = completion.choices[0]?.message?.content
    if (!raw) return []

    const parsed = JSON.parse(raw) as { items?: unknown }
    if (!Array.isArray(parsed.items)) return []

    return parsed.items.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 8)
  } catch (error) {
    console.error('generateMealGroceryItems:', error)
    return []
  }
}
