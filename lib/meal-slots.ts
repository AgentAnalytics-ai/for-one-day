export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const

export type MealSlot = (typeof MEAL_SLOTS)[number]

export type DayMeals = Record<MealSlot, string | null>

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

export const MEAL_SLOT_COLUMN: Record<MealSlot, 'breakfast_title' | 'lunch_title' | 'title' | 'snack_title'> = {
  breakfast: 'breakfast_title',
  lunch: 'lunch_title',
  dinner: 'title',
  snack: 'snack_title',
}

export const MEAL_SLOT_INTENT_PLACEHOLDER: Record<MealSlot, string> = {
  breakfast: 'Quick · high protein · kid-friendly…',
  lunch: 'Light · packable · leftovers…',
  dinner: 'High protein · quick · no fish · Mexican…',
  snack: 'Healthy · sweet · after school…',
}

export const MEAL_SLOT_SERVING_TIME: Record<MealSlot, string> = {
  breakfast: '7:30 AM',
  lunch: '12:00 PM',
  dinner: '6:00 PM',
  snack: '3:30 PM',
}

export function isMealSlot(value: unknown): value is MealSlot {
  return typeof value === 'string' && (MEAL_SLOTS as readonly string[]).includes(value)
}

/** Breakfast until 10:30, lunch until 2:30, then dinner. Snack is never the default. */
export function defaultMealSlotForTime(hour: number, minute = 0): MealSlot {
  const minutes = hour * 60 + minute
  if (minutes < 10 * 60 + 30) return 'breakfast'
  if (minutes < 14 * 60 + 30) return 'lunch'
  return 'dinner'
}

export function emptyDayMeals(): DayMeals {
  return { breakfast: null, lunch: null, dinner: null, snack: null }
}
