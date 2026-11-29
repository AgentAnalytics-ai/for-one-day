'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { BrandIcon, type BrandIconName } from '@/components/brand/brand-icon'
import type { TodayListGlance } from '@/app/actions/list-actions'
import { GroceryRunPanel } from '@/components/dashboard/grocery-run-panel'
import { TodayMealsGlance } from '@/components/dashboard/today-meals-glance'
import { SpecialMealDialog } from '@/components/dashboard/today-planned-card'
import { WeekMealSuggest } from '@/components/planner/week-meal-suggest'
import { emptyDayMeals, MEAL_SLOT_LABEL, MEAL_SLOTS, type DayMeals, type MealSlot } from '@/lib/meal-slots'
import { TODAY_MODE_LABEL, type TodayMode } from '@/lib/today-intent'
import { cn } from '@/lib/utils'

const IDLE_RESET_MS = 2 * 60 * 1000

type TodayIntentHubProps = {
  planDate: string
  initialMeals: DayMeals | null
  defaultSlot: MealSlot
  canEditMeals: boolean
  listGlance: TodayListGlance | null
  /** True while the resting dashboard is showing (Dinner / Store). */
  onRestChange?: (atRest: boolean) => void
}

type PanelMode = TodayMode | 'week' | 'cook'

const PANEL_LABEL: Record<PanelMode, string> = {
  ...TODAY_MODE_LABEL,
  week: 'Week plan',
  cook: 'What are you cooking?',
}

const SLOT_ICON: Record<MealSlot, BrandIconName> = {
  breakfast: 'flame',
  lunch: 'plate',
  dinner: 'plate-cutlery',
  snack: 'check',
}

type Seed = {
  mode: PanelMode
  slot?: MealSlot
  text?: string
  slots?: MealSlot[]
  beyondWeek?: boolean
  /** Open the planned meal's walk-through right away. */
  cook?: boolean
  nonce: number
}

/**
 * Today — deterministic kitchen actions only; no freeform wall AI ask.
 */
export function TodayIntentHub({
  planDate,
  initialMeals,
  defaultSlot,
  canEditMeals,
  listGlance,
  onRestChange,
}: TodayIntentHubProps) {
  const [seed, setSeed] = useState<Seed>({ mode: 'today', nonce: 0 })
  const [meals, setMeals] = useState<DayMeals>(initialMeals ?? emptyDayMeals())
  const [groceryCount, setGroceryCount] = useState(listGlance?.shopping.openCount ?? 0)
  const [specialDraft, setSpecialDraft] = useState<{ title: string; date: string; slot: MealSlot } | null>(null)

  useEffect(() => {
    setMeals(initialMeals ?? emptyDayMeals())
  }, [initialMeals])

  useEffect(() => {
    setGroceryCount(listGlance?.shopping.openCount ?? 0)
  }, [listGlance?.shopping.openCount])

  const go = (mode: PanelMode, options?: Omit<Seed, 'mode' | 'nonce'>) => {
    setSeed((prev) => ({ mode, ...options, nonce: prev.nonce + 1 }))
  }

  // Resting Home — clear leftover deep links so refresh never dumps into dinner.
  useEffect(() => {
    if (window.location.hash === '#plan-dinner') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  useEffect(() => {
    onRestChange?.(seed.mode === 'today')
  }, [seed.mode, onRestChange])

  const goHome = () => go('today')

  useEffect(() => {
    // Reset back to the simple home panel after inactivity.
    if (seed.mode === 'today' || seed.mode === 'week') return
    let timer = window.setTimeout(reset, IDLE_RESET_MS)
    function reset() {
      setSeed((prev) => ({ mode: 'today', nonce: prev.nonce + 1 }))
    }
    const bump = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(reset, IDLE_RESET_MS)
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => document.addEventListener(e, bump, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach((e) => document.removeEventListener(e, bump))
    }
  }, [seed.mode])

  const slot = seed.slot ?? defaultSlot

  return (
    <div className="today-intent">
      {seed.mode !== 'today' ? (
        <button type="button" onClick={goHome} className="today-intent__back">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Home
        </button>
      ) : null}

      <section
        className="today-intent__panel"
        aria-label={PANEL_LABEL[seed.mode]}
      >
        {seed.mode === 'today' ? (
          <TodayNowPanel
            meals={meals}
            listGlance={listGlance}
            groceryCount={groceryCount}
            fromMealsCount={listGlance?.shopping.fromMealsCount ?? 0}
            onMeals={() => go('cook')}
            onGroceries={() => go('groceries')}
          />
        ) : seed.mode === 'cook' ? (
          <CookPicker
            meals={meals}
            nowSlot={defaultSlot}
            onPick={(s) => go('meal', { slot: s, cook: Boolean(meals[s]) })}
          />
        ) : seed.mode === 'week' ? (
          <WeekMealSuggest
            key={seed.nonce}
            canUse={canEditMeals}
            inline
            autoRun
            initialNotes={seed.text}
            initialSlots={seed.slots}
            intro={
              seed.beyondWeek
                ? 'This plans the next 7 days. Save it, then ask again next week for the rest.'
                : undefined
            }
            onClose={goHome}
          />
        ) : seed.mode === 'groceries' ? (
          <GroceryRunPanel
            key={seed.nonce}
            canEdit={Boolean(listGlance?.canEdit)}
            initialDraft={seed.text}
            onCountChange={setGroceryCount}
          />
        ) : (
          <TodayMealsGlance
            key={seed.nonce}
            variant={seed.mode === 'pantry' ? 'pantry' : 'ideas'}
            planDate={planDate}
            initialMeals={meals}
            defaultSlot={slot}
            initialIntent={seed.text}
            startCooking={seed.cook}
            canEdit={canEditMeals}
            groceryCount={groceryCount}
            onMealsChange={setMeals}
            onSwitchVariant={() => go(seed.mode === 'pantry' ? 'meal' : 'pantry', { slot })}
          />
        )}
      </section>

      {specialDraft ? (
        <SpecialMealDialog todayKey={planDate} initial={specialDraft} onClose={() => setSpecialDraft(null)} />
      ) : null}
    </div>
  )
}

/** "Ready to cook" never assumes dinner — the family picks which meal first. */
function CookPicker({
  meals,
  nowSlot,
  onPick,
}: {
  meals: DayMeals
  nowSlot: MealSlot
  onPick: (slot: MealSlot) => void
}) {
  return (
    <div className="today-now kitchen-wall--animate">
      <p className="today-cook__prompt">What are you cooking?</p>
      {MEAL_SLOTS.map((s) => {
        const title = meals[s]
        return (
          <button key={s} type="button" onClick={() => onPick(s)} className="today-now__row">
            <span className="today-now__icon">
              <BrandIcon name={SLOT_ICON[s]} size="xl" />
            </span>
            <span className="today-now__body">
              <span className="today-now__label">
                {MEAL_SLOT_LABEL[s]}
                {s === nowSlot ? <span className="today-cook__now"> · Up next</span> : null}
              </span>
              <span className={cn('today-now__title', !title && 'today-now__title--muted')}>
                {title ?? `Plan ${MEAL_SLOT_LABEL[s].toLowerCase()}`}
              </span>
              <span className="today-now__detail">
                {title
                  ? s === 'snack'
                    ? 'Planned'
                    : 'Walk me through it'
                  : 'Get ideas, or cook with what you have'}
              </span>
            </span>
            <ChevronRight className="today-now__chevron h-5 w-5" aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

function TodayNowPanel({
  meals,
  listGlance,
  groceryCount,
  fromMealsCount,
  onMeals,
  onGroceries,
}: {
  meals: DayMeals
  listGlance: TodayListGlance | null
  groceryCount: number
  fromMealsCount: number
  onMeals: () => void
  onGroceries: () => void
}) {
  // Two jobs only — cook, or go to the store. To-dos live under Groceries.
  const plannedCount = MEAL_SLOTS.filter((s) => meals[s]).length
  const nextPlanned = MEAL_SLOTS.map((s) => meals[s]).find(Boolean)
  const emptyTonight = plannedCount === 0
  const storeDetail =
    fromMealsCount > 0
      ? `${fromMealsCount} from your meals${groceryCount > fromMealsCount ? ` · ${groceryCount} total` : ''} — check off as you shop`
      : groceryCount > 0
        ? 'Check off as you shop'
        : plannedCount > 0
          ? 'Add what you’re out of — or pull from Week'
          : 'Dinner first — the list fills as you plan'

  return (
    <div className="today-now kitchen-wall--animate">
      <button
        type="button"
        onClick={onMeals}
        className={cn('today-now__row', emptyTonight && 'today-now__row--spotlight')}
      >
        <span className={cn('today-now__icon', emptyTonight && 'today-now__icon--spotlight')}>
          <BrandIcon name="plate" size="xl" />
        </span>
        <span className="today-now__body">
          <span className="today-now__label">Dinner & meals</span>
          <span className="today-now__title">{plannedCount > 0 ? 'Ready to cook' : 'What’s for dinner?'}</span>
          <span className="today-now__detail">
            {plannedCount > 0
              ? nextPlanned
                ? `${nextPlanned}${plannedCount > 1 ? ` · +${plannedCount - 1} more` : ''}`
                : `${plannedCount} planned — pick one`
              : 'Tap to pick a meal and start planning'}
          </span>
        </span>
        <ChevronRight className="today-now__chevron h-5 w-5" aria-hidden />
      </button>

      {listGlance?.success ? (
        <button
          type="button"
          onClick={onGroceries}
          className={cn('today-now__row', emptyTonight && 'today-now__row--quiet')}
        >
          <span className="today-now__icon">
            <BrandIcon name="basket" size="xl" />
          </span>
          <span className="today-now__body">
            <span className="today-now__label">Store run</span>
            <span className={cn('today-now__title', groceryCount === 0 && 'today-now__title--muted')}>
              {groceryCount > 0
                ? fromMealsCount > 0
                  ? `${groceryCount} to buy · from meals`
                  : `${groceryCount} to buy`
                : 'List is clear'}
            </span>
            <span className="today-now__detail">{storeDetail}</span>
          </span>
          <ChevronRight className="today-now__chevron h-5 w-5" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}
