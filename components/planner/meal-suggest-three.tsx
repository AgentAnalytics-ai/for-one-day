'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { BrandIcon } from '@/components/brand/brand-icon'
import { runQuickMealIdeas } from '@/app/actions/meal-suggest-actions'
import { AiProcessBadge } from '@/components/ui/ai-process-badge'
import { MEAL_QUICK_SUGGEST_COUNT } from '@/lib/meal-suggest-ai'
import type { MealSlot } from '@/lib/meal-slots'
import { cn } from '@/lib/utils'

type MealSuggestThreeProps = {
  selectedTitle?: string
  onSelect: (title: string) => void
  /** e.g. "high protein", "quick", "no fish" — debounced into AI suggest */
  notes?: string
  canUseAi?: boolean
  autoLoad?: boolean
  disabled?: boolean
  /** Hides outer chrome — use inside a parent intent panel */
  embedded?: boolean
  slot?: MealSlot
  /** `ingredients`: `notes` is what's at home, and ideas are built from it. */
  intentKind?: 'notes' | 'ingredients'
}

type IdeasResult = Awaited<ReturnType<typeof runQuickMealIdeas>>

/** Same request in one page session → no second AI call (tab switches, idle resets, remounts). */
const ideasCache = new Map<string, IdeasResult>()

const SWIPE_KEEP = 72
const SWIPE_PASS = -72

/**
 * Controllable meal ideas — keep or pass each one (swipe or buttons).
 * Opens on usual meals (free); AI when someone asks / Fresh ideas / more.
 */
export function MealSuggestThree({
  selectedTitle = '',
  onSelect,
  notes = '',
  canUseAi = true,
  autoLoad = true,
  disabled = false,
  embedded = false,
  slot = 'dinner',
  intentKind = 'notes',
}: MealSuggestThreeProps) {
  const fromIngredients = intentKind === 'ingredients'
  const [ideas, setIdeas] = useState<string[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [source, setSource] = useState<'ai' | 'rotation'>('ai')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const passedRef = useRef<string[]>([])

  const load = useCallback(
    (excludeTitles: string[] = [], intentNotes?: string, useAi = true) => {
      if (!canUseAi) return
      setError(null)
      const text = intentNotes?.trim() || undefined
      const cacheKey =
        excludeTitles.length === 0
          ? [slot, intentKind, useAi ? 'ai' : 'usual', text?.toLowerCase() ?? ''].join('|')
          : null

      const apply = (result: IdeasResult) => {
        if (!result.success) {
          setError(result.error ?? 'Could not load ideas.')
          setIdeas([])
          return
        }
        setIdeas(result.ideas)
        setFavorites(result.favorites)
        setSource(result.source)
        setNotice(result.noticeMessage ?? null)
        setHasLoaded(true)
        if (result.error) setError(result.error)
      }

      const cached = cacheKey ? ideasCache.get(cacheKey) : undefined
      if (cached) {
        apply(cached)
        return
      }

      setLoading(true)
      runQuickMealIdeas({
        excludeTitles,
        notes: fromIngredients ? undefined : text,
        ingredients: fromIngredients ? text : undefined,
        slot,
        useAi,
      })
        .then((result) => {
          if (cacheKey && result.success && !result.notice) ideasCache.set(cacheKey, result)
          apply(result)
        })
        .finally(() => setLoading(false))
    },
    [canUseAi, slot, fromIngredients, intentKind]
  )

  const intent = notes.trim()

  useEffect(() => {
    if (!canUseAi || !autoLoad) return
    if (fromIngredients && !intent) return
    passedRef.current = []
    load([], intent, Boolean(intent))
  }, [intent, canUseAi, autoLoad, load, fromIngredients])

  const passIdea = (title: string) => {
    passedRef.current = [...passedRef.current, title]
    setIdeas((prev) => {
      const next = prev.filter((t) => t.toLowerCase() !== title.toLowerCase())
      if (next.length === 0 && canUseAi) {
        // Deck empty — fetch a fresh hand, excluding everything passed this session.
        queueMicrotask(() => load(passedRef.current, intent, source === 'ai' || Boolean(intent)))
      }
      return next
    })
  }

  const keepIdea = (title: string) => {
    onSelect(title)
  }

  if (!canUseAi) return null

  if (fromIngredients && !intent && !loading) {
    return (
      <p className="text-sm text-[#5C6478]">
        List a few things you have — we’ll suggest {MEAL_QUICK_SUGGEST_COUNT} meals that use them.
      </p>
    )
  }

  const intentLabel = intent ? intent.charAt(0).toUpperCase() + intent.slice(1) : null

  return (
    <div className={embedded ? 'space-y-2.5' : 'space-y-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {!embedded ? (
            <>
              <p className="section-label">Suggest {MEAL_QUICK_SUGGEST_COUNT}</p>
              {source === 'ai' && ideas.length > 0 ? <AiProcessBadge step="suggest" /> : null}
              {source === 'rotation' && ideas.length > 0 ? (
                <span className="text-[10px] font-medium text-[#5C6478]">From your rotation</span>
              ) : null}
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#5C6478]">
                {loading
                  ? fromIngredients
                    ? 'Finding meals with what you have…'
                    : intent
                      ? `Finding ${intent.toLowerCase()} ideas…`
                      : 'Lining up ideas…'
                  : fromIngredients && source === 'ai'
                    ? 'Meals with what you have'
                    : intentLabel && source === 'ai'
                      ? `Ideas for ${intentLabel.toLowerCase()}`
                      : source === 'rotation' && !notice && ideas.length > 0
                        ? 'Your usual — keep or pass'
                        : ideas.length > 0
                          ? 'Keep or pass'
                          : 'Say what sounds good'}
              </p>
              {!loading && source === 'ai' && ideas.length > 0 ? (
                <AiProcessBadge step="suggest" className="scale-90" />
              ) : null}
            </>
          )}
        </div>
        {hasLoaded && !loading ? (
          <button
            type="button"
            onClick={() => {
              const exclude = [...passedRef.current, ...ideas]
              passedRef.current = exclude
              load(exclude, intent, true)
            }}
            disabled={disabled}
            className={embedded ? 'tap-link -mr-2 shrink-0 text-primary-900/80' : 'text-xs font-medium text-[#5C6478] transition-colors hover:text-primary-900 disabled:opacity-50'}
          >
            {embedded && source !== 'ai' ? (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                Fresh ideas
              </>
            ) : (
              `${MEAL_QUICK_SUGGEST_COUNT} more`
            )}
          </button>
        ) : null}
      </div>

      {!embedded && !autoLoad && !hasLoaded && !loading ? (
        <button
          type="button"
          onClick={() => load([], intent)}
          disabled={disabled}
          className="touch-tablet inline-flex items-center gap-2 rounded-full border border-[#E7E2DA] bg-white px-4 py-2.5 text-sm font-medium text-primary-900 shadow-sm transition-colors hover:border-[#D4CFC6] hover:bg-[#FAF7F2] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          Suggest {MEAL_QUICK_SUGGEST_COUNT}
        </button>
      ) : loading ? (
        <div className="meal-idea-deck" aria-busy="true" aria-label="Loading meal ideas">
          {Array.from({ length: MEAL_QUICK_SUGGEST_COUNT }).map((_, i) => (
            <div key={i} className="meal-idea-card meal-idea-card--skeleton" />
          ))}
        </div>
      ) : ideas.length > 0 ? (
        <>
          <p className="meal-idea-deck__hint" aria-hidden>
            Slide right to keep · left to pass
          </p>
          <ul className="meal-idea-deck" aria-label="Meal ideas — keep or pass">
            {ideas.map((title) => (
              <li key={title}>
                <MealIdeaCard
                  title={title}
                  selected={selectedTitle.trim().toLowerCase() === title.toLowerCase()}
                  disabled={disabled || loading}
                  onKeep={() => keepIdea(title)}
                  onPass={() => passIdea(title)}
                />
              </li>
            ))}
          </ul>
        </>
      ) : hasLoaded ? (
        <p className="text-sm text-[#5C6478]">
          {error ??
            (notice
              ? `${notice} Name the meal yourself for now.`
              : fromIngredients
                ? 'No good matches yet — add another ingredient or two.'
                : intent
                  ? 'No ideas came back — try different words or name the meal yourself.'
                  : 'Say what sounds good above, or tap Fresh ideas.')}
        </p>
      ) : null}

      {notice && !loading && ideas.length > 0 ? (
        <p className="text-sm text-[#5C6478]" role="status">
          {notice} Showing your usual meals.
        </p>
      ) : null}

      {favorites.length > 0 && source === 'ai' ? (
        <div>
          <p
            className={
              embedded
                ? 'mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5C6478]/80'
                : 'section-label mb-2'
            }
          >
            From your home
          </p>
          <ul className="meal-idea-deck meal-idea-deck--favorites" aria-label="Favorites">
            {favorites.map((title) => (
              <li key={`fav-${title}`}>
                <MealIdeaCard
                  title={title}
                  selected={selectedTitle.trim().toLowerCase() === title.toLowerCase()}
                  disabled={disabled}
                  muted
                  onKeep={() => keepIdea(title)}
                  onPass={() => passIdea(title)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function MealIdeaCard({
  title,
  selected,
  disabled,
  muted = false,
  onKeep,
  onPass,
}: {
  title: string
  selected: boolean
  disabled?: boolean
  muted?: boolean
  onKeep: () => void
  onPass: () => void
}) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startX = useRef(0)
  const startY = useRef(0)
  const axis = useRef<'x' | 'y' | null>(null)
  const dxRef = useRef(0)

  const settle = (finalDx: number) => {
    if (finalDx >= SWIPE_KEEP) {
      setDx(140)
      window.setTimeout(() => {
        onKeep()
        setDx(0)
      }, 140)
      return
    }
    if (finalDx <= SWIPE_PASS) {
      setDx(-140)
      window.setTimeout(() => {
        onPass()
        setDx(0)
      }, 140)
      return
    }
    setDx(0)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled) return
    startX.current = e.clientX
    startY.current = e.clientY
    axis.current = null
    dxRef.current = 0
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || disabled) return
    const mx = e.clientX - startX.current
    const my = e.clientY - startY.current
    if (!axis.current) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return
      axis.current = Math.abs(mx) >= Math.abs(my) ? 'x' : 'y'
      if (axis.current === 'y') {
        setDragging(false)
        setDx(0)
        return
      }
    }
    if (axis.current !== 'x') return
    e.preventDefault()
    const next = Math.max(-160, Math.min(160, mx))
    dxRef.current = next
    setDx(next)
  }

  const onPointerUp = () => {
    if (!dragging) return
    setDragging(false)
    settle(dxRef.current)
  }

  const keepProgress = Math.min(1, Math.max(0, dx / SWIPE_KEEP))
  const passProgress = Math.min(1, Math.max(0, -dx / Math.abs(SWIPE_PASS)))

  return (
    <div
      className={cn(
        'meal-idea-card',
        selected && 'meal-idea-card--selected',
        muted && 'meal-idea-card--muted',
        dragging && 'meal-idea-card--dragging'
      )}
      style={{
        transform: dx ? `translateX(${dx}px)` : undefined,
        transition: dragging ? 'none' : 'transform 0.18s ease, box-shadow 0.15s ease, border-color 0.15s ease',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="group"
      aria-label={title}
    >
      <span
        className="meal-idea-card__veil meal-idea-card__veil--pass"
        style={{ opacity: passProgress * 0.9 }}
        aria-hidden
      >
        Pass
      </span>
      <span
        className="meal-idea-card__veil meal-idea-card__veil--keep"
        style={{ opacity: keepProgress * 0.9 }}
        aria-hidden
      >
        Keep
      </span>

      <span className="meal-idea-card__title">{title}</span>

      <span className="meal-idea-card__actions">
        <button
          type="button"
          className="meal-idea-card__btn meal-idea-card__btn--pass"
          onClick={(e) => {
            e.stopPropagation()
            onPass()
          }}
          disabled={disabled}
          aria-label={`Pass ${title}`}
        >
          <BrandIcon name="pass" size="lg" />
        </button>
        <button
          type="button"
          className="meal-idea-card__btn meal-idea-card__btn--keep"
          onClick={(e) => {
            e.stopPropagation()
            onKeep()
          }}
          disabled={disabled}
          aria-label={`Keep ${title}`}
        >
          <BrandIcon name="lock" size="lg" />
        </button>
      </span>
    </div>
  )
}
