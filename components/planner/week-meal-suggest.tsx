'use client'

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUp, CalendarDays, Loader2, Sparkles, X } from 'lucide-react'
import {
  refineWeekMealSuggest,
  runWeekMealSuggest,
  saveWeekMealSuggestions,
} from '@/app/actions/week-meal-suggest-actions'
import type { WeekMealDaySuggestion, WeekMealSuggestPlan } from '@/lib/week-meal-suggest-ai'
import type { MealSlot } from '@/lib/meal-slots'
import { AiProcessBadge } from '@/components/ui/ai-process-badge'

type WeekSlot = 'breakfast' | 'lunch' | 'dinner'

type WeekMealSuggestProps = {
  canUse: boolean
  /** Open immediately (e.g. from the Today ask line). */
  defaultOpen?: boolean
  initialNotes?: string
  /** Only plan these meals; empty or missing means breakfast, lunch, and dinner. */
  initialSlots?: MealSlot[]
  /** Run the AI as soon as it opens — the request was already asked. */
  autoRun?: boolean
  /** Render in place (Today panel) instead of as a sheet. */
  inline?: boolean
  /** Short line shown above the form, e.g. why only 7 days are planned. */
  intro?: string
  hideTrigger?: boolean
  onClose?: () => void
}

function includesFrom(slots: MealSlot[] | undefined): Record<WeekSlot, boolean> {
  const named = (slots ?? []).filter((s): s is WeekSlot => s !== 'snack')
  if (named.length === 0) return { breakfast: true, lunch: true, dinner: true }
  return {
    breakfast: named.includes('breakfast'),
    lunch: named.includes('lunch'),
    dinner: named.includes('dinner'),
  }
}

const SLOT_LABEL: Record<WeekSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }

export function WeekMealSuggest({
  canUse,
  defaultOpen = false,
  initialNotes = '',
  initialSlots,
  autoRun = false,
  inline = false,
  intro,
  hideTrigger = false,
  onClose,
}: WeekMealSuggestProps) {
  const router = useRouter()
  const [open, setOpenState] = useState(defaultOpen || inline)
  const [mounted, setMounted] = useState(false)
  const [notes, setNotes] = useState(initialNotes)
  const [include, setInclude] = useState<Record<WeekSlot, boolean>>(() => includesFrom(initialSlots))
  const [plan, setPlan] = useState<WeekMealSuggestPlan | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [savedBanner, setSavedBanner] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [changeDraft, setChangeDraft] = useState('')
  const [changesMade, setChangesMade] = useState<string[]>([])
  const [refineNote, setRefineNote] = useState<string | null>(null)
  const [isRefining, startRefining] = useTransition()
  const autoRan = useRef(false)

  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next)
      if (!next) onClose?.()
    },
    [onClose]
  )

  useEffect(() => setMounted(true), [])

  const reset = useCallback(() => {
    setPlan(null)
    setSelected(new Set())
    setError(null)
    setSavedBanner(null)
    setChangeDraft('')
    setChangesMade([])
    setRefineNote(null)
  }, [])

  useEffect(() => {
    if (inline) return
    if (!open) {
      const t = window.setTimeout(reset, 320)
      return () => window.clearTimeout(t)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [inline, open, reset, setOpen])

  useEffect(() => {
    if (inline || !open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [inline, open])

  const handleRun = useCallback(() => {
    setError(null)
    setSavedBanner(null)
    startTransition(async () => {
      const result = await runWeekMealSuggest({
        notes: notes.trim() || undefined,
        includeBreakfast: include.breakfast,
        includeLunch: include.lunch,
        includeDinner: include.dinner,
      })
      if (!result.success || !result.plan) {
        setError(result.error ?? 'Could not line up ideas.')
        return
      }
      setPlan(result.plan)
      setSelected(new Set(result.plan.days.map((d) => d.planDate)))
    })
  }, [include, notes])

  useEffect(() => {
    if (!autoRun || !open || autoRan.current) return
    autoRan.current = true
    handleRun()
  }, [autoRun, open, handleRun])

  const handleSave = () => {
    if (!plan) return
    setError(null)
    const days = plan.days.filter((d) => selected.has(d.planDate))
    startTransition(async () => {
      const result = await saveWeekMealSuggestions(days, include)
      if (!result.success) {
        setError(result.error ?? 'Could not save.')
        return
      }
      setSavedBanner(result.saved === 1 ? '1 day added to your week' : `${result.saved} days added to your week`)
      if (result.failed) {
        setError(`${result.failed} day${result.failed === 1 ? '' : 's'} didn’t save — ${result.error ?? 'try again.'}`)
      }
      router.refresh()
    })
  }

  const handleRefine = () => {
    const change = changeDraft.trim()
    if (!plan || !change) return
    setError(null)
    setRefineNote(null)
    startRefining(async () => {
      const result = await refineWeekMealSuggest({
        days: plan.days,
        change,
        earlierRequests: [notes.trim(), ...changesMade].filter(Boolean),
        include,
      })
      if (!result.success || !result.plan) {
        setError(result.error ?? 'Couldn’t update the plan.')
        return
      }
      const changed = result.plan.days.filter((d) => {
        const before = plan.days.find((p) => p.planDate === d.planDate)
        return before && (before.breakfast !== d.breakfast || before.lunch !== d.lunch || before.dinner !== d.dinner)
      })
      setPlan(result.plan)
      setChangesMade((prev) => [...prev, change])
      setChangeDraft('')
      setRefineNote(
        changed.length === 0
          ? 'Nothing needed changing.'
          : `Updated ${changed.map((d) => d.weekday).join(', ')}.`
      )
    })
  }

  const toggleDay = (planDate: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(planDate)) next.delete(planDate)
      else next.add(planDate)
      return next
    })
  }

  const updateDay = (planDate: string, slot: WeekSlot, value: string) => {
    if (!plan) return
    setPlan({
      days: plan.days.map((d) => (d.planDate === planDate ? { ...d, [slot]: value || null } : d)),
    })
  }

  if (!canUse) return null

  const planning = isPending && !plan
  const slotsAsked = (Object.keys(include) as WeekSlot[]).filter((s) => include[s])
  const heading = inline
    ? slotsAsked.length === 3
      ? 'Your week'
      : `${slotsAsked.map((s) => SLOT_LABEL[s]).join(' & ')} this week`
    : 'Suggest your week'

  const body = (
    <>
      {savedBanner ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900">
          {savedBanner}
        </div>
      ) : null}

      {planning ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center text-[#5C6478]" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin text-primary-900/60" aria-hidden />
          <p className="text-base">Lining up {slotsAsked.map((s) => SLOT_LABEL[s].toLowerCase()).join(' and ')} for 7 days…</p>
        </div>
      ) : !plan ? (
        <div className="space-y-4 pb-2">
          {intro ? (
            <p className="rounded-xl border border-primary-200/80 bg-primary-50/40 px-4 py-3 text-sm text-primary-900">
              {intro}
            </p>
          ) : null}
          <fieldset className="flex flex-wrap gap-2">
            <legend className="section-label mb-2 w-full">Include</legend>
            {(Object.keys(SLOT_LABEL) as WeekSlot[]).map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={include[slot]}
                onClick={() => setInclude((prev) => ({ ...prev, [slot]: !prev[slot] }))}
                className={`rounded-full border px-3.5 py-2 text-sm font-medium transition-smooth ${
                  include[slot]
                    ? 'border-primary-900 bg-primary-900 text-white'
                    : 'border-[#E7E2DA] bg-white text-[#5C6478]'
                }`}
              >
                {SLOT_LABEL[slot]}
              </button>
            ))}
          </fieldset>

          <label className="block">
            <span className="section-label mb-1.5 block">Anything to plan around?</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={400}
              placeholder="Easy lunches, one GF, use our taco night twice…"
              className="field-input resize-none"
            />
          </label>

          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="pb-2">
          {intro ? <p className="pb-2 text-sm text-[#5C6478]">{intro}</p> : null}
          {plan.days.map((day) => (
            <DaySuggestionCard
              key={day.planDate}
              day={day}
              checked={selected.has(day.planDate)}
              onToggle={() => toggleDay(day.planDate)}
              onChange={updateDay}
              slots={slotsAsked}
            />
          ))}
          {!savedBanner ? (
            <form
              className="week-plan-refine"
              onSubmit={(e) => {
                e.preventDefault()
                handleRefine()
              }}
            >
              <label className="min-w-0 flex-1">
                <span className="sr-only">Change anything?</span>
                <input
                  type="text"
                  value={changeDraft}
                  onChange={(e) => setChangeDraft(e.target.value)}
                  placeholder="Change anything? “Swap Tuesday for tacos”, “make it all gluten free”"
                  maxLength={200}
                  disabled={isRefining}
                  enterKeyHint="send"
                  className="week-plan-refine__input"
                />
              </label>
              <button
                type="submit"
                disabled={isRefining || !changeDraft.trim()}
                className="today-ask__button today-ask__button--go"
                aria-label="Update plan"
              >
                {isRefining ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ArrowUp className="h-5 w-5" aria-hidden />}
              </button>
            </form>
          ) : null}
          {refineNote ? (
            <p className="mt-2 text-sm text-[#5C6478]" role="status">
              {refineNote}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </>
  )

  const footer = planning ? null : !plan ? (
    <button
      type="button"
      onClick={handleRun}
      disabled={isPending || slotsAsked.length === 0}
      className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-base"
    >
      <Sparkles className="h-4 w-4" />
      Suggest our week
    </button>
  ) : savedBanner ? (
    <div className="flex flex-col gap-2 sm:flex-row">
      {inline ? (
        <Link href="/week" className="btn-primary flex flex-1 items-center justify-center gap-2 py-3 text-base">
          <CalendarDays className="h-4 w-4" aria-hidden />
          See my week
        </Link>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(false)}
        className={inline ? 'btn-secondary py-3 text-base sm:px-5' : 'btn-primary w-full py-3 text-base'}
      >
        Done
      </button>
    </div>
  ) : (
    <div className="flex flex-col gap-2 sm:flex-row">
      <button
        type="button"
        onClick={handleSave}
        disabled={isPending || isRefining || selected.size === 0}
        className="btn-primary flex flex-1 items-center justify-center gap-2 py-3 text-base disabled:opacity-50"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving…
          </>
        ) : (
          `Add ${selected.size} day${selected.size === 1 ? '' : 's'} to week`
        )}
      </button>
      <button type="button" onClick={reset} disabled={isPending} className="btn-secondary py-3 text-base sm:px-5">
        Start over
      </button>
    </div>
  )

  const header: ReactNode = (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <AiProcessBadge step="suggest" />
      </div>
      <h2 id="week-meal-suggest-title" className="font-serif text-xl font-medium text-primary-900">
        {heading}
      </h2>
      {inline && initialNotes ? (
        <p className="mt-0.5 line-clamp-2 text-sm text-[#5C6478]">“{initialNotes}”</p>
      ) : !inline ? (
        <p className="mt-0.5 text-sm text-[#5C6478]">
          AI lines up meals from your home, calendar, and notes — tweak, then save.
        </p>
      ) : null}
    </div>
  )

  if (inline) {
    return (
      <section className="week-plan-inline kitchen-wall--animate" aria-labelledby="week-meal-suggest-title">
        <header className="week-plan-inline__header">{header}</header>
        <div className="week-plan-inline__body">{body}</div>
        {footer ? <footer className="week-plan-inline__footer">{footer}</footer> : null}
      </section>
    )
  }

  const sheet =
    open && mounted
      ? createPortal(
          <div
            className="sheet-backdrop-enter fixed inset-0 z-[100] flex items-end justify-center bg-primary-900/50 backdrop-blur-[3px] sm:items-center sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="week-meal-suggest-title"
            onClick={() => setOpen(false)}
          >
            <div
              className="sheet-panel-enter flex max-h-[min(92dvh,44rem)] w-full max-w-lg flex-col overflow-hidden rounded-t-[1.75rem] bg-[#FAF7F2] shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center pt-3 sm:hidden" aria-hidden>
                <span className="h-1 w-10 rounded-full bg-[#D4CFC6]" />
              </div>

              <header className="flex items-start justify-between gap-3 border-b border-[#E7E2DA] px-5 py-4">
                {header}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="touch-tablet rounded-full p-2 text-[#5C6478] hover:bg-white"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-5 py-4">{body}</div>

              {footer ? (
                <footer className="shrink-0 border-t border-[#E7E2DA] bg-[#FAF7F2] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  {footer}
                </footer>
              ) : null}
            </div>
          </div>,
          document.body
        )
      : null

  if (hideTrigger) return sheet

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reset()
          setOpen(true)
        }}
        className="inline-flex items-center gap-2 rounded-full border border-[#E7E2DA] bg-white px-4 py-2.5 text-sm font-medium text-primary-900 shadow-sm hover:border-[#D4CFC6] hover:bg-[#FAF7F2]"
      >
        <CalendarDays className="h-4 w-4 text-primary-800" />
        Suggest your week
      </button>
      {sheet}
    </>
  )
}

function DaySuggestionCard({
  day,
  checked,
  onToggle,
  onChange,
  slots,
}: {
  day: WeekMealDaySuggestion
  checked: boolean
  onToggle: () => void
  onChange: (planDate: string, slot: WeekSlot, value: string) => void
  slots: WeekSlot[]
}) {
  const single = slots.length === 1
  return (
    <article className={`week-plan-day ${checked ? '' : 'week-plan-day--off'}`}>
      <label className="week-plan-day__head">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="h-5 w-5 rounded border-[#D4CFC6] text-primary-900"
          aria-label={`Include ${day.weekday}`}
        />
        <span className="font-serif text-base font-medium text-primary-900">{day.weekday}</span>
      </label>
      <div className="week-plan-day__meals">
        {slots.map((slot) => (
          <label key={slot} className={single ? 'week-plan-day__meal week-plan-day__meal--single' : 'week-plan-day__meal'}>
            <span className={single ? 'sr-only' : 'week-plan-day__slot'}>{SLOT_LABEL[slot]}</span>
            <input
              type="text"
              value={day[slot] ?? ''}
              onChange={(e) => onChange(day.planDate, slot, e.target.value)}
              maxLength={60}
              className="week-plan-day__input"
              aria-label={`${day.weekday} ${SLOT_LABEL[slot].toLowerCase()}`}
            />
          </label>
        ))}
      </div>
    </article>
  )
}
