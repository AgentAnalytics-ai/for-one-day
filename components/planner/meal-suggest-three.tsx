'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { runQuickMealIdeas } from '@/app/actions/meal-suggest-actions'
import { AiProcessBadge } from '@/components/ui/ai-process-badge'
import { MEAL_QUICK_SUGGEST_COUNT } from '@/lib/meal-suggest-ai'
import type { MealSlot } from '@/lib/meal-slots'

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

/**
 * Three meal ideas. Opens on the household's usual meals (free); AI runs only when
 * someone asks — a submitted intent, "Fresh ideas", or "3 more".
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
  const excludeRef = useRef<string[]>([])

  const load = useCallback(
    (excludeTitles: string[] = [], intentNotes?: string, useAi = true) => {
      if (!canUseAi) return
      excludeRef.current = excludeTitles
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
          // Don't cache "AI is off / limit" fallbacks — they should retry once AI is back.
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
    load([], intent, Boolean(intent))
  }, [intent, canUseAi, autoLoad, load, fromIngredients])

  if (!canUseAi) return null

  if (fromIngredients && !intent && !loading) {
    return (
      <p className="text-sm text-[#5C6478]">
        List a few things you have — we’ll suggest {MEAL_QUICK_SUGGEST_COUNT} meals that use them.
      </p>
    )
  }

  const intentLabel = intent
    ? intent.charAt(0).toUpperCase() + intent.slice(1)
    : null

  return (
    <div className={embedded ? 'space-y-2.5' : 'space-y-3'}>
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="section-label">Suggest {MEAL_QUICK_SUGGEST_COUNT}</p>
            {source === 'ai' && ideas.length > 0 ? <AiProcessBadge step="suggest" /> : null}
            {source === 'rotation' && ideas.length > 0 ? (
              <span className="text-[10px] font-medium text-[#5C6478]">From your rotation</span>
            ) : null}
          </div>
          {hasLoaded && ideas.length > 0 ? (
            <button
              type="button"
              onClick={() => load(ideas, intent)}
              disabled={loading || disabled}
              className="text-xs font-medium text-[#5C6478] transition-colors hover:text-primary-900 disabled:opacity-50"
            >
              {MEAL_QUICK_SUGGEST_COUNT} more
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                      ? 'Your usual — tap one to plan it'
                      : 'Tap one to plan it'}
            </p>
            {!loading && source === 'ai' && ideas.length > 0 ? (
              <AiProcessBadge step="suggest" className="scale-90" />
            ) : null}
          </div>
          {hasLoaded && !loading && (source === 'ai' || !notice) ? (
            <button
              type="button"
              onClick={() => (source === 'ai' ? load(ideas, intent) : load([], intent, true))}
              disabled={loading || disabled}
              className="tap-link -mr-2 shrink-0 text-primary-900/80"
            >
              {source === 'ai' ? (
                `${MEAL_QUICK_SUGGEST_COUNT} more`
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  Fresh ideas
                </>
              )}
            </button>
          ) : null}
        </div>
      )}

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
      ) : loading && !embedded ? (
        <p className="flex items-center gap-2 text-sm text-[#5C6478]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {intent ? `Finding ${intent.toLowerCase()} ideas…` : `Lining up ${MEAL_QUICK_SUGGEST_COUNT} ideas…`}
        </p>
      ) : loading && embedded ? (
        <div className="flex flex-wrap gap-2" aria-busy="true" aria-label="Loading meal ideas">
          {Array.from({ length: MEAL_QUICK_SUGGEST_COUNT }).map((_, i) => (
            <span
              key={i}
              className="meal-suggest-chip-skeleton h-9 min-w-[7rem] animate-pulse rounded-full bg-[#E7E2DA]/60"
            />
          ))}
        </div>
      ) : ideas.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {ideas.map((title) => (
            <MealChip
              key={title}
              title={title}
              selected={selectedTitle.trim().toLowerCase() === title.toLowerCase()}
              disabled={disabled || loading}
              embedded={embedded}
              onSelect={() => onSelect(title)}
            />
          ))}
        </div>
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
          <p className={embedded ? 'mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5C6478]/80' : 'section-label mb-2'}>
            From your home
          </p>
          <div className="flex flex-wrap gap-2">
            {favorites.map((title) => (
              <MealChip
                key={`fav-${title}`}
                title={title}
                selected={selectedTitle.trim().toLowerCase() === title.toLowerCase()}
                disabled={disabled}
                muted
                embedded={embedded}
                onSelect={() => onSelect(title)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MealChip({
  title,
  selected,
  disabled,
  muted = false,
  embedded = false,
  onSelect,
}: {
  title: string
  selected: boolean
  disabled?: boolean
  muted?: boolean
  embedded?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`touch-tablet rounded-full border font-medium transition-smooth disabled:opacity-50 ${
        embedded ? 'px-4 py-2.5 text-sm' : 'px-3.5 py-2 text-sm'
      } ${
        selected
          ? 'border-primary-900 bg-primary-900 text-white shadow-sm'
          : muted
            ? 'border-transparent bg-white/50 text-[#5C6478] hover:bg-white/80 hover:text-primary-900'
            : embedded
              ? 'border-white/80 bg-white text-primary-900 shadow-sm hover:border-primary-200 hover:bg-primary-50/40'
              : 'border-[#E7E2DA] bg-white text-primary-900 hover:border-primary-300 hover:bg-primary-50/50'
      }`}
    >
      {title}
    </button>
  )
}
