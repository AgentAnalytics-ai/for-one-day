'use client'

import { useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, Star, X } from 'lucide-react'
import { addSpecialMeal, removeSpecialMeal, type SpecialMeal } from '@/app/actions/meal-actions'
import { SunMotif } from '@/components/brand/sun-motif'
import { MEAL_SLOT_LABEL, MEAL_SLOTS, type DayMeals, type MealSlot } from '@/lib/meal-slots'
import { cn } from '@/lib/utils'

function noon(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00`)
}

function dayLabel(planDate: string): string {
  const date = noon(planDate)
  if (Number.isNaN(date.getTime())) return 'Today'
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

function shortDay(planDate: string): string {
  return noon(planDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((noon(toKey).getTime() - noon(fromKey).getTime()) / 86_400_000)
}

function inDays(todayKey: string, planDate: string): string {
  const n = daysBetween(todayKey, planDate)
  if (n <= 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n < 7) return noon(planDate).toLocaleDateString('en-US', { weekday: 'long' })
  return `in ${n} days`
}

function addDaysKey(dateKey: string, days: number): string {
  const d = noon(dateKey)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type TodayPlannedCardProps = {
  planDate: string
  meals: DayMeals | null
  specialSlots: MealSlot[]
  upcoming: SpecialMeal[]
  canEdit: boolean
}

/**
 * What's settled: today's meals, then special meals coming up (Thanksgiving, a birthday).
 * Everyday meals plan 7 days out; anything further is added here as a special meal.
 */
export function TodayPlannedCard({ planDate, meals, specialSlots, upcoming, canEdit }: TodayPlannedCardProps) {
  const [adding, setAdding] = useState(false)
  const planned = MEAL_SLOTS.filter((slot) => meals?.[slot])
  if (!planDate || (planned.length === 0 && upcoming.length === 0 && !canEdit)) return null

  return (
    <section className="today-planned" aria-label="Planned meals">
      {planned.length > 0 ? (
        <Link href="/week#today" className="today-planned__today" aria-label={`Planned for ${dayLabel(planDate)}`}>
          <div className="today-planned__head">
            <SunMotif className="h-5 w-7 shrink-0" />
            <span className="today-planned__label">Planned</span>
            <span className="today-planned__day">{dayLabel(planDate)}</span>
          </div>
          <ul className="today-planned__meals">
            {planned.map((slot) => (
              <li key={slot}>
                <span className="today-planned__slot">
                  {MEAL_SLOT_LABEL[slot]}
                  {specialSlots.includes(slot) ? (
                    <Star className="today-planned__star" aria-label="Special meal" />
                  ) : null}
                </span>
                <span className="today-planned__title">{meals?.[slot]}</span>
              </li>
            ))}
          </ul>
        </Link>
      ) : null}

      {upcoming.length > 0 ? (
        <div className="today-planned__upcoming">
          <div className="today-planned__head">
            {planned.length === 0 ? <SunMotif className="h-5 w-7 shrink-0" /> : null}
            <span className="today-planned__label">Coming up</span>
          </div>
          <ul className="today-planned__meals">
            {upcoming.map((meal) => (
              <UpcomingRow key={`${meal.planDate}-${meal.slot}`} meal={meal} todayKey={planDate} canEdit={canEdit} />
            ))}
          </ul>
        </div>
      ) : null}

      {canEdit ? (
        <button type="button" onClick={() => setAdding(true)} className="today-planned__add">
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Special meal
        </button>
      ) : null}

      {adding ? <SpecialMealDialog todayKey={planDate} onClose={() => setAdding(false)} /> : null}
    </section>
  )
}

function UpcomingRow({ meal, todayKey, canEdit }: { meal: SpecialMeal; todayKey: string; canEdit: boolean }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [isPending, startTransition] = useTransition()

  const remove = () => {
    startTransition(async () => {
      const result = await removeSpecialMeal(meal.planDate, meal.slot)
      if (result.success) router.refresh()
      else setConfirming(false)
    })
  }

  return (
    <li className="today-planned__special">
      <span className="today-planned__slot">
        {shortDay(meal.planDate)} · {inDays(todayKey, meal.planDate)}
      </span>
      <span className="today-planned__title">{meal.title}</span>
      {confirming ? (
        <span className="today-planned__confirm">
          <button type="button" onClick={remove} disabled={isPending} className="today-planned__confirm-yes">
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
            Remove
          </button>
          <button type="button" onClick={() => setConfirming(false)} disabled={isPending} className="tap-link text-xs">
            Keep
          </button>
        </span>
      ) : canEdit ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="today-planned__remove"
          aria-label={`Remove ${meal.title}`}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </li>
  )
}

export function SpecialMealDialog({
  todayKey,
  initial,
  onClose,
}: {
  todayKey: string
  /** Prefilled by Luna, e.g. "Thanksgiving dinner Nov 26". */
  initial?: { title?: string; date?: string; slot?: MealSlot }
  onClose: () => void
}) {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.date ?? '')
  const [slot, setSlot] = useState<MealSlot>(initial?.slot ?? 'dinner')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    setMounted(true)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const save = () => {
    setError(null)
    startTransition(async () => {
      const result = await addSpecialMeal({ planDate: date, slot, title })
      if (!result.success) {
        setError(result.error ?? 'Couldn’t save — try again.')
        return
      }
      router.refresh()
      onClose()
    })
  }

  if (!mounted) return null

  return createPortal(
    <div
      className="sheet-backdrop-enter fixed inset-0 z-[100] flex items-end justify-center bg-primary-900/50 backdrop-blur-[3px] sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="special-meal-title"
      onClick={onClose}
    >
      <form
        className="sheet-panel-enter w-full max-w-md rounded-t-[1.75rem] bg-[#FAF7F2] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim() && date) save()
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="special-meal-title" className="font-serif text-xl font-medium text-primary-900">
              Add a special meal
            </h2>
            <p className="mt-0.5 text-sm text-[#5C6478]">
              Holidays and birthdays, any date this year. Everyday meals plan a week at a time.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-tablet rounded-full p-2 text-[#5C6478] hover:bg-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="section-label mb-1.5 block">Meal</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Thanksgiving Dinner"
              maxLength={80}
              autoFocus
              autoComplete="off"
              disabled={isPending}
              className="field-input border-[#E7E2DA] bg-white"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
            <label className="block">
              <span className="section-label mb-1.5 block">Date</span>
              <input
                type="date"
                value={date}
                min={todayKey}
                max={addDaysKey(todayKey, 365)}
                onChange={(e) => setDate(e.target.value)}
                disabled={isPending}
                className="field-input border-[#E7E2DA] bg-white"
              />
            </label>

            <fieldset>
              <legend className="section-label mb-1.5 block">For</legend>
              <div className="special-meal__slots" role="radiogroup">
                {MEAL_SLOTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={slot === s}
                    onClick={() => setSlot(s)}
                    className={cn('special-meal__slot', slot === s && 'special-meal__slot--on')}
                  >
                    {MEAL_SLOT_LABEL[s]}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isPending || !title.trim() || !date}
            className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-base disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Star className="h-4 w-4" aria-hidden />}
            Save special meal
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
