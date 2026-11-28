import type { MealSlot } from '@/lib/meal-slots'

export const TODAY_MODES = ['today', 'meal', 'pantry', 'groceries'] as const

export type TodayMode = (typeof TODAY_MODES)[number]

export const TODAY_MODE_LABEL: Record<TodayMode, string> = {
  today: 'What’s on today',
  meal: 'Plan a meal',
  pantry: 'Cook with what I have',
  groceries: 'Grocery run',
}

/** Things the ask line can't do — answered honestly with the nearest thing it can. */
export type TodayHelpReason = 'inventory' | 'other'

export type TodayIntentRoute = {
  /**
   * `week`: multi-day planning — opens the week planner rather than a Today panel.
   * `answer`: a kitchen question — one short AI answer (1 credit).
   * `help`: can't be done — stay put and explain, never spend an AI credit.
   */
  mode: TodayMode | 'week' | 'answer' | 'help'
  slot?: MealSlot
  /** Leftover text for the destination (meal notes, ingredients, grocery items, or the question). */
  text?: string
  /** Asked for more than the 7 days the week planner covers (e.g. "2 weeks"). */
  beyondWeek?: boolean
  reason?: TodayHelpReason
  /** A short grocery item pulled from the question, e.g. "onions" — offered as a one-tap add. */
  item?: string
  /** Week plans: only the meals named ("prep lunches" → lunch); empty means all. */
  slots?: MealSlot[]
}

const SLOT_PATTERNS: Array<[MealSlot, RegExp]> = [
  ['breakfast', /\b(breakfasts?|brunch(es)?)\b/],
  ['lunch', /\blunch(es)?\b/],
  ['snack', /\bsnacks?\b/],
  ['dinner', /\b(dinners?|suppers?|tonight)\b/],
]

const PANTRY = /\b(i have|we have|i['’]ve got|we['’]ve got|got some|leftovers?|fridge|pantry|use up|using|cook with|make with|what can i make)\b/
const GROCERIES = /\b(groceries|grocery|shopping|store|buy|pick up)\b|\badd\b.+\b(list|groceries)\b/
/** "we have 20 minutes" is a time limit, not an ingredient list. */
const TIME_LIMIT = /\b(\d+|an?|half an?)\s*(min|mins|minutes|hours?|hrs?)\b/
const NEED = /\b(we|i) need\b|\bwe['’]re out of\b|\bout of\b/
const MEAL_WORDS = /\b(ideas?|recipes?|meals?|something|quick|easy|healthy|cook|eat|sides?|goes with)\b/
const MULTI_DAY =
  /\b(weeks?|weekly|meal ?prep|batch cook(ing)?|prep for|month|monthly|(next|for|\d+|two|three|few) days)\b/
const BEYOND_WEEK = /\b((2|3|4|two|three|four|couple( of)?|few) weeks|fortnight|month|monthly|1[0-9] days|[2-9][0-9] days)\b/
const TODAY = /\b(today|schedule|calendar|events?|to-?dos?|tasks?|agenda|what['’]?s on)\b/

/** "how about tacos" / "what about soup" are suggestions, not questions. */
const QUESTION_LEAD =
  /^(?!(how|what) about\b)(who|what|when|where|why|how|which|is|are|was|were|does|do|did|can|could|will|would|should|has|have)\b/
const STORE_NAMES =
  /\b(costco|walmart|target|kroger|aldi|trader joe['’]?s|whole foods|publix|safeway|h-?e-?b|sam['’]?s( club)?|wegmans|meijer|sprouts|amazon|instacart)\b/
const STORE =
  /\b(in stock|on sale|price|prices|coupons?|open (now|today|late|until)|store hours|near me|deliver(y|s)?|how much (is|are|do|does)|where (can|do|should) (i|we) (buy|get|find))\b/
const INVENTORY = /^((do|did|have) (we|i) (still )?(have|need|got)|(is|are) there (any|some))\b/
const COOKING =
  /^(how (do|should|long|to|much|many)|what temp(erature)?|when is .+ done|can (i|you|we) (freeze|substitute|swap|use|reheat|eat)|is it (safe|ok|okay))\b/
const OFF_TOPIC =
  /^(hi|hey|hello|yo|thanks|thank you|ok|okay|test(ing)?)\b|\b(joke|poem|story|song|essay|homework|translate|news|sports?|score|who won|stocks?)\b/
const HELP_FILLER =
  /\b(does|do|did|is|are|was|were|where|can|could|how much|how many|price of|prices?|cost|costs|they|we|i|you|still|have|has|got|need|any|some|sell|sells|carry|carries|in stock|on sale|coupons?|buy|get|find|there|left|at|in|from|the|fridge|pantry|stores?|open|hours|late|until|now|right now|today|near me|deliver(y|s)?)\b/gi

function tidy(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;?!-]+$/g, '')
    .trim()
}

function stripPantryLead(text: string): string {
  return tidy(
    text
      .replace(/\b(what can i (make|cook) with|cook with what i have|cook with|make with|use up|using)\b/gi, ' ')
      .replace(/\b(i have|we have|i've got|we've got|got some|in the fridge|in the pantry|leftover|leftovers)\b/gi, ' ')
      .replace(/\b(for )?(breakfast|brunch|lunch|dinner|supper|tonight|snacks?)\b/gi, ' ')
  )
}

function stripGroceryLead(text: string): string {
  return tidy(
    tidy(
      text
        .replace(/\b(grocery run|from the store|at the store)\b/gi, ' ')
        .replace(/\b(add|buy|pick up|get|we need|need|we['’]re out of|out of)\b/gi, ' ')
        .replace(/\b(to )?(the )?(grocery|groceries|shopping)( list)?\b/gi, ' ')
        .replace(/\b(to )?(the )?list\b/gi, ' ')
    ).replace(/^((i|we|to|some|a)\s+)+/i, '')
  )
}

/** "does costco have onions?" → "onions"; empty when there's no short item to offer. */
function helpItem(text: string): string {
  const item = tidy(text.replace(new RegExp(STORE_NAMES.source, 'gi'), ' ').replace(HELP_FILLER, ' '))
  return item.length <= 40 && item.split(' ').length <= 4 ? item : ''
}

/** Questions get answered; obvious chit-chat and "do we have…?" are handled free, on-device. */
function questionRoute(text: string, lower: string, slot: MealSlot | undefined): TodayIntentRoute | null {
  if (OFF_TOPIC.test(lower) && !slot && !MEAL_WORDS.test(lower)) return { mode: 'help', reason: 'other' }
  if (!QUESTION_LEAD.test(lower)) return null

  if (STORE_NAMES.test(lower) || STORE.test(lower)) {
    return { mode: 'answer', text, item: helpItem(text) }
  }
  if (INVENTORY.test(lower)) return { mode: 'help', reason: 'inventory', item: helpItem(text) }
  if (PANTRY.test(lower)) return null
  if (COOKING.test(lower)) return { mode: 'answer', text }

  const plansSomething =
    slot || MEAL_WORDS.test(lower) || GROCERIES.test(lower) || TODAY.test(lower) || MULTI_DAY.test(lower)
  return plansSomething ? null : { mode: 'answer', text }
}

/**
 * Instant, on-device routing for the Today ask line — no AI round-trip.
 * The destination (meal ideas, groceries) does the smart part.
 */
export function routeTodayIntent(raw: string): TodayIntentRoute {
  const text = raw.trim()
  const lower = text.toLowerCase()
  if (!lower) return { mode: 'today' }

  const slot = SLOT_PATTERNS.find(([, re]) => re.test(lower))?.[0]

  const question = questionRoute(text, lower, slot)
  if (question) return question

  if (PANTRY.test(lower) && !TIME_LIMIT.test(lower)) {
    return { mode: 'pantry', slot, text: stripPantryLead(text) }
  }
  if (GROCERIES.test(lower) || (NEED.test(lower) && !slot && !MEAL_WORDS.test(lower))) {
    return { mode: 'groceries', text: stripGroceryLead(text) }
  }
  // Week beats calendar for meal asks: "today and next week" / "eat this week".
  // But "what's on this week" is the agenda — not a meal plan.
  const scheduleOnly = TODAY.test(lower) && !slot && !MEAL_WORDS.test(lower)
  if (MULTI_DAY.test(lower) && !scheduleOnly) {
    const slots = SLOT_PATTERNS.filter(([s, re]) => s !== 'snack' && re.test(lower.replace(/\btonight\b/, ''))).map(
      ([s]) => s
    )
    return { mode: 'week', text, beyondWeek: BEYOND_WEEK.test(lower), slots }
  }
  // "What's on today" → calendar. "What should I eat today" → meal (has eat/cook/ideas).
  if (scheduleOnly) {
    return { mode: 'today' }
  }
  return { mode: 'meal', slot, text }
}

/** "chicken, rice and spinach" → ["chicken", "rice", "spinach"] */
export function splitItems(text: string): string[] {
  return text
    .split(/,|\band\b|\n|;|\+/i)
    .map((s) => tidy(s))
    .filter(Boolean)
    .slice(0, 20)
}
