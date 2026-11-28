'use client'

import { useEffect, useRef, useState, useTransition, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUp, Check, ChevronRight, Loader2, Pencil, Refrigerator, Sparkles, Trash2 } from 'lucide-react'
import { deleteShoppingItems, getMealGroceriesOnList } from '@/app/actions/list-actions'
import { setMealSlot, type MealPlanRow } from '@/app/actions/meal-actions'
import { DinnerHelper } from '@/components/planner/dinner-helper'
import { MealGroceryOffer } from '@/components/planner/meal-grocery-offer'
import { MealSuggestThree } from '@/components/planner/meal-suggest-three'
import { AiProcessBadge } from '@/components/ui/ai-process-badge'
import {
  emptyDayMeals,
  MEAL_SLOT_INTENT_PLACEHOLDER,
  MEAL_SLOT_LABEL,
  MEAL_SLOTS,
  type DayMeals,
  type MealSlot,
} from '@/lib/meal-slots'
import { splitItems } from '@/lib/today-intent'
import { cn } from '@/lib/utils'

type TodayMealsGlanceProps = {
  planDate: string
  initialMeals?: DayMeals | null
  defaultSlot: MealSlot
  canEdit: boolean
  groceryCount?: number
  /** `pantry`: the intent box takes ingredients at home instead of a craving. */
  variant?: 'ideas' | 'pantry'
  initialIntent?: string
  /** Open straight into the recipe walk-through for the planned meal ("Ready to cook"). */
  startCooking?: boolean
  onMealsChange?: (meals: DayMeals) => void
  /** Swap between "what sounds good" and "what do you have". */
  onSwitchVariant?: () => void
}

function rowToDayMeals(meal: MealPlanRow | undefined): DayMeals {
  if (!meal) return emptyDayMeals()
  return {
    breakfast: meal.breakfastTitle,
    lunch: meal.lunchTitle,
    dinner: meal.title,
    snack: meal.snackTitle,
  }
}

/**
 * Today’s meals — pick a meal of the day → intent → Suggest 3 (AI) → tap to plan → groceries / walk-through.
 */
export function TodayMealsGlance({
  planDate,
  initialMeals,
  defaultSlot,
  canEdit,
  groceryCount = 0,
  variant = 'ideas',
  initialIntent = '',
  startCooking = false,
  onMealsChange,
  onSwitchVariant,
}: TodayMealsGlanceProps) {
  const router = useRouter()
  const pantry = variant === 'pantry'
  const [meals, setMeals] = useState<DayMeals>(initialMeals ?? emptyDayMeals())
  const [slot, setSlot] = useState<MealSlot>(defaultSlot)
  // A request (or pantry mode) opens straight into suggestions even when the slot is already planned.
  const [editing, setEditing] = useState(
    Boolean(initialMeals?.[defaultSlot]) && (pantry || Boolean(initialIntent.trim()))
  )
  const [intent, setIntent] = useState(initialIntent)
  // What was actually asked (Enter / arrow) — AI runs on this, never per keystroke.
  const [askedIntent, setAskedIntent] = useState(initialIntent)
  const [haveItems, setHaveItems] = useState<string[]>([])
  const [exactTitle, setExactTitle] = useState('')
  const [showExactName, setShowExactName] = useState(false)
  const [helperOpen, setHelperOpen] = useState(
    startCooking && defaultSlot !== 'snack' && Boolean(initialMeals?.[defaultSlot])
  )
  const [isPending, startTransition] = useTransition()
  const [justSaved, setJustSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [groceryReloadKey, setGroceryReloadKey] = useState(0)
  const [localGroceryCount, setLocalGroceryCount] = useState(groceryCount)
  const [removing, setRemoving] = useState<{
    loading: boolean
    items: Array<{ id: string; title: string }>
    withGroceries: boolean
  } | null>(null)

  const mealTitle = meals[slot] ?? ''
  const hasMeal = Boolean(mealTitle)
  const slotLabel = MEAL_SLOT_LABEL[slot]
  const slotWord = slotLabel.toLowerCase()

  useEffect(() => {
    setMeals(initialMeals ?? emptyDayMeals())
  }, [initialMeals])

  useEffect(() => {
    setLocalGroceryCount(groceryCount)
  }, [groceryCount])

  const selectSlot = (next: MealSlot) => {
    if (next === slot) return
    setSlot(next)
    setEditing(pantry && Boolean(meals[next]))
    if (!pantry) {
      setIntent('')
      setAskedIntent('')
    }
    setExactTitle('')
    setShowExactName(false)
    setRemoving(null)
    setError(null)
  }

  const startRemove = () => {
    setRemoving({ loading: true, items: [], withGroceries: true })
    getMealGroceriesOnList({ planDate, slot }, mealTitle).then((res) => {
      setRemoving((prev) => (prev ? { ...prev, loading: false, items: res.items } : prev))
    })
  }

  const saveSlot = (title: string | null, removeGroceryIds: string[] = []) => {
    if (!planDate) return
    setError(null)
    startTransition(async () => {
      if (removeGroceryIds.length > 0) {
        const removed = await deleteShoppingItems(removeGroceryIds)
        if (!removed.success) {
          setError(removed.error ?? 'Could not update groceries. Try again.')
          return
        }
        setLocalGroceryCount((n) => Math.max(0, n - removed.removed))
      }
      const result = await setMealSlot(planDate, slot, title)
      if (!result.success) {
        setError(result.error ?? 'Could not save. Try again.')
        return
      }
      setRemoving(null)
      const nextMeals = rowToDayMeals(result.meal)
      setMeals(nextMeals)
      onMealsChange?.(nextMeals)
      setHaveItems(pantry && title ? splitItems(askedIntent) : [])
      setIntent('')
      setAskedIntent('')
      setExactTitle('')
      setShowExactName(false)
      setEditing(false)
      if (title) {
        setJustSaved(true)
        setGroceryReloadKey((k) => k + 1)
        window.setTimeout(() => setJustSaved(false), 900)
      }
      router.refresh()
    })
  }

  if (!canEdit) {
    const planned = MEAL_SLOTS.filter((s) => meals[s])
    return (
      <Link
        href="/week#today"
        className="today-glance-card kw-dinner-glance-card kitchen-wall--animate block p-4 sm:p-5 lg:p-6"
      >
        <p className="section-label mb-2">Today’s meals</p>
        {planned.length > 0 ? (
          <ul className="space-y-1">
            {planned.map((s) => (
              <li key={s} className="flex items-baseline gap-3">
                <span className="w-20 shrink-0 text-sm font-medium text-[#5C6478]">{MEAL_SLOT_LABEL[s]}</span>
                <span className="glance-card-title font-serif font-medium text-primary-900">{meals[s]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="glance-card-title font-serif font-medium text-[#5C6478]">Nothing planned yet</p>
        )}
        <p className="glance-card-detail mt-1.5 text-[#5C6478]">Pro unlocks meal planning for your home</p>
      </Link>
    )
  }

  return (
    <>
      <article
        className={cn(
          'today-glance-card kw-dinner-glance-card kitchen-wall--animate p-4 sm:p-5 lg:p-6',
          hasMeal && !editing && 'kw-dinner-glance-card--planned',
          justSaved && 'meal-save-glow'
        )}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="section-label">Today’s meals</p>
          <Link href="/week#today" className="tap-link -my-2 -mr-2">
            This week →
          </Link>
        </div>

        <MealSlotTabs active={slot} meals={meals} onSelect={selectSlot} />

        <div role="tabpanel" id={`meal-panel-${slot}`} aria-labelledby={`meal-tab-${slot}`} className="mt-4">
          {hasMeal && !editing ? (
            <>
              <p className="glance-card-title font-serif font-medium text-primary-900">{mealTitle}</p>
              <p className="glance-card-detail mt-1.5 text-[#5C6478]">
                {localGroceryCount > 0 ? `${localGroceryCount} on Groceries · ` : ''}
                Planned for {slotWord}
              </p>

              {removing ? (
                <div className="meal-remove" role="group" aria-label={`Remove ${slotWord}`}>
                  <p className="font-medium text-primary-900">
                    Remove {mealTitle} from {slotWord}?
                  </p>
                  {removing.loading ? (
                    <p className="flex items-center gap-2 text-sm text-[#5C6478]">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Checking groceries…
                    </p>
                  ) : removing.items.length > 0 ? (
                    <label className="meal-remove__groceries">
                      <input
                        type="checkbox"
                        checked={removing.withGroceries}
                        onChange={(e) => setRemoving({ ...removing, withGroceries: e.target.checked })}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#D4CFC6]"
                      />
                      <span>
                        Also take {removing.items.length === 1 ? 'it' : `these ${removing.items.length}`} off Groceries:{' '}
                        <span className="text-[#5C6478]">{removing.items.map((i) => i.title).join(' · ')}</span>
                      </span>
                    </label>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        saveSlot(null, removing.withGroceries ? removing.items.map((i) => i.id) : [])
                      }
                      disabled={isPending || removing.loading}
                      className="touch-tablet inline-flex items-center gap-1.5 rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                      Remove {slotWord}
                    </button>
                    <button type="button" onClick={() => setRemoving(null)} disabled={isPending} className="tap-link">
                      Keep it
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <MealGroceryOffer
                    key={`${slot}-${mealTitle}`}
                    mealTitle={mealTitle}
                    source={{ planDate, slot }}
                    canUse={canEdit}
                    reloadKey={groceryReloadKey}
                    haveItems={haveItems}
                    onAdded={(count) => setLocalGroceryCount((n) => n + count)}
                  />

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {slot !== 'snack' ? (
                      <button
                        type="button"
                        onClick={() => setHelperOpen(true)}
                        className="touch-tablet inline-flex items-center gap-2 rounded-full bg-primary-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-950"
                      >
                        <AiProcessBadge step="recipe" className="border-white/30 bg-white/10 text-white" />
                        Walk me through it
                        <ChevronRight className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setExactTitle(mealTitle)
                        setEditing(true)
                      }}
                      className="touch-tablet inline-flex items-center gap-1.5 rounded-full border border-[#E7E2DA] bg-white px-4 py-2 text-sm font-medium text-[#5C6478] transition-colors hover:border-[#D4CFC6] hover:text-primary-900"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Change
                    </button>
                    <button type="button" onClick={startRemove} className="tap-link">
                      Remove
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <p className="glance-card-title font-serif font-medium text-[#5C6478]">
                {pantry
                  ? `Cook ${slotWord} with what you have`
                  : editing
                    ? `Change ${slotWord}`
                    : `What’s for ${slotWord}?`}
              </p>

              <div className="mt-3 space-y-3">
                <div className="meal-suggest-panel">
                  <form
                    className="meal-suggest-panel__intent flex items-end gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      setAskedIntent(intent.trim())
                    }}
                  >
                    <label className="block min-w-0 flex-1">
                      <span className="meal-suggest-panel__intent-label">
                        {pantry ? (
                          <Refrigerator className="h-3.5 w-3.5 text-primary-900/50" aria-hidden />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-primary-900/50" aria-hidden />
                        )}
                        {pantry ? 'What do you have?' : 'What sounds good?'}
                      </span>
                      <input
                        type="text"
                        value={intent}
                        onChange={(e) => setIntent(e.target.value)}
                        placeholder={pantry ? 'Chicken, rice, spinach…' : MEAL_SLOT_INTENT_PLACEHOLDER[slot]}
                        disabled={isPending}
                        className="meal-suggest-panel__input"
                        autoComplete="off"
                        enterKeyHint="search"
                        maxLength={160}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={isPending || !intent.trim() || intent.trim() === askedIntent}
                      className="today-ask__button today-ask__button--go -mb-1"
                      aria-label={pantry ? 'Find meals' : 'Get ideas'}
                    >
                      <ArrowUp className="h-5 w-5" aria-hidden />
                    </button>
                  </form>

                  <div className="meal-suggest-panel__ideas">
                    <MealSuggestThree
                      key={`${variant}-${slot}`}
                      slot={slot}
                      intentKind={pantry ? 'ingredients' : 'notes'}
                      notes={askedIntent}
                      onSelect={(title) => saveSlot(title)}
                      canUseAi={canEdit}
                      autoLoad
                      embedded
                      disabled={isPending}
                    />
                  </div>
                </div>

                <div className="border-t border-[#F0EBE3]/80 pt-2">
                  {!showExactName ? (
                    <div className="-ml-3 flex flex-wrap items-center gap-x-1">
                      {onSwitchVariant ? (
                        <button type="button" onClick={onSwitchVariant} className="tap-link">
                          {pantry ? 'Get ideas instead →' : 'Cook with what I have →'}
                        </button>
                      ) : null}
                      <button type="button" onClick={() => setShowExactName(true)} className="tap-link">
                        I know the exact meal →
                      </button>
                      {editing ? (
                        <>
                          <button type="button" onClick={() => setEditing(false)} className="tap-link">
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(false)
                              startRemove()
                            }}
                            disabled={isPending}
                            className="tap-link text-red-700/80 hover:text-red-800"
                          >
                            Remove {slotWord}
                          </button>
                        </>
                      ) : null}
                    </div>
                  ) : (
                    <form
                      className="space-y-2"
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (exactTitle.trim()) saveSlot(exactTitle)
                      }}
                    >
                      <label className="block">
                        <span className="section-label mb-1.5 block">Exact meal name</span>
                        <input
                          type="text"
                          value={exactTitle}
                          onChange={(e) => setExactTitle(e.target.value)}
                          placeholder={slot === 'snack' ? 'Apples and peanut butter' : 'Garlic butter steak'}
                          disabled={isPending}
                          className="field-input border-[#E7E2DA] bg-white"
                          autoComplete="off"
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={isPending || !exactTitle.trim()}
                          className="touch-tablet inline-flex items-center justify-center gap-1.5 rounded-full bg-primary-900 px-4 py-2 text-sm font-medium text-white hover:bg-primary-950 disabled:opacity-50"
                        >
                          {isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                          ) : (
                            <Check className="h-4 w-4" aria-hidden />
                          )}
                          Plan {slotWord}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowExactName(false)
                            setExactTitle('')
                          }}
                          className="tap-link"
                        >
                          Back to suggestions
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </>
          )}

          {error ? (
            <p className="mt-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </article>

      {hasMeal && slot !== 'snack' ? (
        <DinnerHelper
          key={slot}
          planDate={planDate}
          initialMealTitle={mealTitle}
          slot={slot}
          canUse={canEdit}
          open={helperOpen}
          onOpenChange={setHelperOpen}
          hideTrigger
        />
      ) : null}
    </>
  )
}

function MealSlotTabs({
  active,
  meals,
  onSelect,
}: {
  active: MealSlot
  meals: DayMeals
  onSelect: (slot: MealSlot) => void
}) {
  const refs = useRef<Record<MealSlot, HTMLButtonElement | null>>({
    breakfast: null,
    lunch: null,
    dinner: null,
    snack: null,
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const index = MEAL_SLOTS.indexOf(active)
    const next = MEAL_SLOTS[(index + step + MEAL_SLOTS.length) % MEAL_SLOTS.length]
    onSelect(next)
    refs.current[next]?.focus()
  }

  return (
    <div role="tablist" aria-label="Meal of the day" className="meal-slot-tabs" onKeyDown={onKeyDown}>
      {MEAL_SLOTS.map((s) => {
        const selected = s === active
        const planned = Boolean(meals[s])
        return (
          <button
            key={s}
            ref={(el) => {
              refs.current[s] = el
            }}
            type="button"
            role="tab"
            id={`meal-tab-${s}`}
            aria-selected={selected}
            aria-controls={`meal-panel-${s}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(s)}
            className="meal-slot-tab"
          >
            {MEAL_SLOT_LABEL[s]}
            {planned ? (
              <>
                <span className="meal-slot-tab__dot" aria-hidden />
                <span className="sr-only">, planned</span>
              </>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
