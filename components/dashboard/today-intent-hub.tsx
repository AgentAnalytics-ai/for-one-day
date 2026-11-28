'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
import { BrandIcon, type BrandIconName } from '@/components/brand/brand-icon'
import { MarkSpark } from '@/components/brand/brand-marks'
import type { TodayListGlance } from '@/app/actions/list-actions'
import { askLuna, type LunaAskResult } from '@/app/actions/luna-ask-actions'
import { GroceryRunPanel } from '@/components/dashboard/grocery-run-panel'
import { KitchenAnswerCard } from '@/components/dashboard/kitchen-answer-card'
import { TodayMealsGlance } from '@/components/dashboard/today-meals-glance'
import { SpecialMealDialog } from '@/components/dashboard/today-planned-card'
import { WeekMealSuggest } from '@/components/planner/week-meal-suggest'
import { emptyDayMeals, MEAL_SLOT_LABEL, MEAL_SLOTS, type DayMeals, type MealSlot } from '@/lib/meal-slots'
import { routeTodayIntent, TODAY_MODE_LABEL, type TodayHelpReason, type TodayMode } from '@/lib/today-intent'
import { cn } from '@/lib/utils'

const IDLE_RESET_MS = 2 * 60 * 1000

type TodayIntentHubProps = {
  planDate: string
  initialMeals: DayMeals | null
  defaultSlot: MealSlot
  canEditMeals: boolean
  listGlance: TodayListGlance | null
  /** True while the resting dashboard is showing (ask + Dinner / Store). */
  onRestChange?: (atRest: boolean) => void
}

type PanelMode = TodayMode | 'answer' | 'week' | 'cook'

const PANEL_LABEL: Record<PanelMode, string> = {
  ...TODAY_MODE_LABEL,
  answer: 'Answer',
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
  item?: string
  slots?: MealSlot[]
  beyondWeek?: boolean
  preset?: { answer: string; groceryItems: string[] }
  /** Open the planned meal's walk-through right away. */
  cook?: boolean
  nonce: number
}

type AskStatus = {
  tone: 'echo' | 'error' | 'info' | 'help' | 'thinking'
  text: string
  action?: { label: string; run: () => void }
}

type LunaRead = Extract<LunaAskResult, { success: true }>

/** Asking the same thing twice in a session never costs a second read (or credit). */
const lunaCache = new Map<string, LunaRead>()

function describeRoute(mode: TodayMode | 'week', slot: MealSlot): string {
  switch (mode) {
    case 'meal':
      return `${MEAL_SLOT_LABEL[slot]} ideas`
    case 'pantry':
      return 'Meals with what you have'
    case 'groceries':
      return 'Grocery run'
    case 'week':
      return 'Week planner'
    default:
      return 'What’s on today'
  }
}

const VOICE_ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone is blocked — allow it in the browser’s address bar, then try again.',
  'service-not-allowed': 'Microphone is blocked — allow it in the browser’s address bar, then try again.',
  'audio-capture': 'No microphone found on this device.',
  network: 'Voice needs an internet connection — try again, or type instead.',
  'no-speech': 'Didn’t catch that — tap the mic and speak again.',
  'language-not-supported': 'Voice isn’t available in this language — type instead.',
}

/**
 * Today — one ask line and four starting points; rests on a calm "what's on today" view.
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
  const [ask, setAsk] = useState('')
  const [meals, setMeals] = useState<DayMeals>(initialMeals ?? emptyDayMeals())
  const [groceryCount, setGroceryCount] = useState(listGlance?.shopping.openCount ?? 0)
  const [status, setStatus] = useState<AskStatus | null>(null)
  const [thinking, setThinking] = useState(false)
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

  // Resting Home only — clear leftover deep links so refresh never dumps into dinner.
  useEffect(() => {
    if (window.location.hash === '#plan-dinner') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  useEffect(() => {
    onRestChange?.(seed.mode === 'today')
  }, [seed.mode, onRestChange])

  const goHome = () => {
    setStatus(null)
    go('today')
  }

  const helpStatus = (reason: TodayHelpReason, item: string): AskStatus => {
    if (reason === 'inventory') {
      return {
        tone: 'help',
        text: 'I can’t see what’s in your kitchen.',
        action: item
          ? { label: `Add ${item} to groceries`, run: () => go('groceries', { text: item }) }
          : { label: 'Cook with what I have', run: () => go('pantry') },
      }
    }
    return { tone: 'help', text: 'I help with cooking, meals, and the store run — try “quick dinner” or “how long to boil eggs”.' }
  }

  const followLuna = (text: string, read: LunaRead) => {
    const echo = (fallback: string) => setStatus({ tone: 'echo', text: read.heading || fallback })
    switch (read.action) {
      case 'answer':
        setStatus(null)
        go('answer', { text, preset: { answer: read.answer, groceryItems: read.groceryItems } })
        return
      case 'off_topic':
        setStatus(helpStatus('other', ''))
        return
      case 'inventory':
        setStatus(helpStatus('inventory', read.groceryItems[0] ?? ''))
        return
      case 'today':
        echo('What’s on today')
        go('today')
        return
      case 'groceries':
        echo('Grocery run')
        go('groceries', { text: read.groceryItems.join(', ') || read.request })
        return
      case 'cook_with':
        echo('Meals with what you have')
        go('pantry', { slot: read.slot ?? undefined, text: read.request })
        return
      case 'special_meal':
        if (canEditMeals) {
          setStatus(null)
          setSpecialDraft({ title: read.request, date: read.date, slot: read.slot ?? 'dinner' })
          return
        }
        break
      case 'week_plan':
        if (canEditMeals) {
          setStatus(null)
          go('week', { text: read.request || text, slots: read.weekSlots, beyondWeek: read.beyondWeek })
          return
        }
        break
    }
    const slot = read.slot ?? defaultSlot
    echo(`${MEAL_SLOT_LABEL[slot]} ideas`)
    go('meal', { slot, text: read.request })
  }

  const submitAsk = async (value = ask) => {
    const text = value.trim()
    if (!text || thinking) return
    setAsk('')

    const key = `${text.toLowerCase()}|${defaultSlot}|${MEAL_SLOTS.map((s) => meals[s] ?? '').join('|')}`
    const cached = lunaCache.get(key)
    if (cached) {
      followLuna(text, cached)
      return
    }

    setThinking(true)
    setStatus({ tone: 'thinking', text: `“${text}”` })
    const read = await askLuna(text, { currentSlot: defaultSlot, todayMeals: meals }).catch(() => null)
    setThinking(false)

    if (read?.success) {
      lunaCache.set(key, read)
      followLuna(text, read)
      return
    }
    if (read && !read.fallback) {
      setStatus({ tone: 'error', text: read.error })
      return
    }
    followDevice(text)
  }

  /** Offline / out-of-credits: the instant on-device router still gets people somewhere useful. */
  const followDevice = (text: string) => {
    const route = routeTodayIntent(text)
    if (route.mode === 'help') {
      setStatus(helpStatus(route.reason ?? 'other', route.item ?? ''))
      return
    }
    if (route.mode === 'answer') {
      setStatus(null)
      go('answer', { text, item: route.item })
      return
    }
    if (route.mode === 'week' && canEditMeals) {
      setStatus(null)
      go('week', { text, slots: route.slots, beyondWeek: route.beyondWeek })
      return
    }
    const mode = route.mode === 'week' ? 'meal' : route.mode
    setStatus({ tone: 'echo', text: describeRoute(mode, route.slot ?? defaultSlot) })
    go(mode, { slot: route.slot, text: route.text })
  }

  useEffect(() => {
    // A week plan costs 3 credits to line up — never throw it away on idle.
    if (seed.mode === 'today' || seed.mode === 'week') return
    let timer = window.setTimeout(reset, IDLE_RESET_MS)
    function reset() {
      setSeed((prev) => ({ mode: 'today', nonce: prev.nonce + 1 }))
      setAsk('')
      setStatus(null)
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
      <AskBar value={ask} busy={thinking} onChange={setAsk} onSubmit={submitAsk} onStatus={setStatus} />

      {status ? (
        <p
          className={cn('today-intent__status', status.tone === 'error' && 'today-intent__status--error')}
          role={status.tone === 'error' ? 'alert' : 'status'}
        >
          {status.tone === 'thinking' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary-900/60" aria-hidden />
          ) : null}
          <span className={cn('min-w-0 flex-1', (status.tone === 'echo' || status.tone === 'thinking') && 'truncate')}>
            {status.tone === 'thinking' ? `Luna is reading ${status.text}` : status.text}
          </span>
          {status.action ? (
            <button
              type="button"
              onClick={() => {
                const { run } = status.action!
                setStatus(null)
                run()
              }}
              className="today-intent__status-action"
            >
              {status.action.label}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="today-intent__status-close"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </p>
      ) : null}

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
        ) : seed.mode === 'answer' ? (
          <KitchenAnswerCard
            key={seed.nonce}
            question={seed.text ?? ''}
            fallbackItem={seed.item}
            preset={seed.preset}
            canAddGroceries={Boolean(listGlance?.canEdit)}
            onGroceriesAdded={(count) => setGroceryCount((n) => n + count)}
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

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: ((event: { error?: string }) => void) | null
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const LISTEN_TIMEOUT_MS = 10_000

function AskBar({
  value,
  busy,
  onChange,
  onSubmit,
  onStatus,
}: {
  value: string
  busy: boolean
  onChange: (value: string) => void
  onSubmit: (value?: string) => void
  onStatus: (status: AskStatus | null) => void
}) {
  const [canListen, setCanListen] = useState(false)
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const timeoutRef = useRef<number | null>(null)

  useEffect(() => {
    setCanListen(Boolean(getSpeechRecognition()))
    return () => {
      recognitionRef.current?.stop()
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    }
  }, [])

  const stopListening = () => {
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = null
    setListening(false)
  }

  const listen = () => {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const Recognition = getSpeechRecognition()
    if (!Recognition) return

    const recognition = new Recognition()
    recognition.lang = navigator.language || 'en-US'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    let settled = false
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? ''
      if (transcript) {
        settled = true
        onChange(transcript)
        onSubmit(transcript)
      }
    }
    recognition.onend = () => {
      stopListening()
      if (!settled) onStatus({ tone: 'info', text: 'Didn’t catch that — tap the mic and speak again.' })
    }
    recognition.onerror = (event) => {
      settled = true
      stopListening()
      if (event.error === 'aborted') {
        onStatus(null)
        return
      }
      onStatus({
        tone: 'error',
        text: VOICE_ERRORS[event.error ?? ''] ?? 'Voice didn’t work this time — type instead.',
      })
    }
    recognitionRef.current = recognition

    try {
      recognition.start()
    } catch {
      onStatus({ tone: 'error', text: 'Voice didn’t start — try again in a moment.' })
      return
    }
    setListening(true)
    onStatus({ tone: 'info', text: 'Listening… try “what’s for dinner” or “we’re out of milk”.' })
    timeoutRef.current = window.setTimeout(() => recognition.stop(), LISTEN_TIMEOUT_MS)
  }

  return (
    <form
      className="today-ask"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <span className="today-ask__icon shrink-0" aria-hidden>
        <MarkSpark className="h-5 w-5" />
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={listening ? 'Listening…' : 'What’s for dinner? Or ask anything kitchen…'}
        className="today-ask__input"
        autoComplete="off"
        enterKeyHint="go"
        maxLength={160}
        aria-label="Ask about dinner, groceries, or cooking"
      />
      {canListen ? (
        <button
          type="button"
          onClick={listen}
          className={cn('today-ask__button today-ask__button--ghost', listening && 'today-ask__button--live')}
          aria-label={listening ? 'Stop listening' : 'Speak'}
          aria-pressed={listening}
        >
          <BrandIcon name="mic" size="xs" className="today-ask__mic" />
        </button>
      ) : null}
      <button
        type="submit"
        disabled={busy || !value.trim()}
        className="today-ask__button today-ask__button--go"
        aria-label={busy ? 'Luna is reading' : 'Go'}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <ArrowUp className="h-4 w-4" aria-hidden />
        )}
      </button>
    </form>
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
              : 'Tap to pick a meal, or ask Luna above'}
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
