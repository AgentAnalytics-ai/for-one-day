/** Shared meal-title rules for invisible-help AI surfaces. */

export function normalizeMealTitle(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s-])\p{Ll}/gu, (c) => c.toUpperCase())
}

export function cleanMealTitleList(titles: string[], max = 24): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of titles) {
    const t = normalizeMealTitle(raw)
    if (!t || t.length > 48) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
    if (out.length >= max) break
  }
  return out
}

export const MEAL_TITLE_RULES = `Meal titles only — 2–5 words, title case, no recipes.
Examples: "Chicken Tacos", "Oatmeal And Fruit", "Turkey Sandwiches".
No steps, no "pull from freezer", no generic filler ("Meal", "Food", "Dinner Idea").
Diet rules (gluten free, dairy free, keto…): prefer meals that naturally fit. Only name the diet in a title
when it's a swap the cook must notice ("Gluten-Free Pasta Primavera") — never prefix every title.
Dishes that come both ways (tacos, wraps, burritos) name the safe version ("Corn Tortilla Tacos").
Gluten free also rules out regular soy sauce — say "Tamari" for stir-fries and teriyaki.`

/** Always-on household rules from Settings — hard constraints for every meal AI call. */
export function kitchenRulesPromptBlock(rules: string | undefined | null): string {
  const cleaned = rules?.trim()
  if (!cleaned) return ''
  return `Always-on household kitchen rules (hard — every meal must follow):\n${cleaned.slice(0, 200)}`
}
