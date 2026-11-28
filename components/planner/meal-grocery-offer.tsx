'use client'

import { useEffect, useState, useTransition } from 'react'
import { Loader2, ShoppingBag } from 'lucide-react'
import {
  addMealGroceries,
  runMealGrocerySuggestions,
} from '@/app/actions/meal-grocery-actions'
import type { GroceryMealSource } from '@/app/actions/list-actions'
import { AiProcessBadge } from '@/components/ui/ai-process-badge'

type MealGroceryOfferProps = {
  mealTitle: string
  /** Tags added items to this meal so removing the meal can take them off the list. */
  source?: GroceryMealSource
  canUse: boolean
  /** Bump when meal changes to reload suggestions. */
  reloadKey?: number
  onAdded?: (count: number) => void
  /** Ingredients already at home — matching items start unchecked. */
  haveItems?: string[]
}

function alreadyHave(item: string, have: string[]): boolean {
  const lower = item.toLowerCase()
  return have.some((h) => {
    const term = h.toLowerCase().trim()
    return term.length > 2 && (lower.includes(term) || term.includes(lower))
  })
}

/**
 * After a meal is planned — offer AI grocery items, write to Supabase list_items.
 */
export function MealGroceryOffer({
  mealTitle,
  source,
  canUse,
  reloadKey = 0,
  onAdded,
  haveItems,
}: MealGroceryOfferProps) {
  const haveKey = (haveItems ?? []).join('|')
  const [items, setItems] = useState<string[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (!canUse || !mealTitle.trim()) return

    let cancelled = false
    setDismissed(false)
    setBanner(null)
    setError(null)
    setNotice(null)
    setLoading(true)
    setItems([])
    setSelected(new Set())

    runMealGrocerySuggestions(mealTitle).then((result) => {
      if (cancelled) return
      if (!result.success) {
        setError(result.error ?? 'Could not load grocery ideas.')
        setLoading(false)
        return
      }
      const have = haveKey ? haveKey.split('|') : []
      setItems(result.items)
      setSelected(
        new Set(
          result.items.flatMap((item, i) => (alreadyHave(item, have) ? [] : [i]))
        )
      )
      setNotice(result.noticeMessage ?? null)
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [mealTitle, canUse, reloadKey, haveKey])

  if (!canUse || dismissed) return null

  if (loading) {
    return (
      <div className="meal-grocery-offer" aria-busy="true" aria-label="Loading grocery ideas">
        <p className="flex items-center gap-2 text-sm text-[#5C6478]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Checking what you need from the store…
        </p>
      </div>
    )
  }

  if (banner) {
    return (
      <div className="meal-grocery-offer meal-grocery-offer--done">
        <p className="text-sm font-medium text-primary-900">{banner}</p>
      </div>
    )
  }

  if (items.length === 0) {
    if (!notice) return null
    return (
      <p className="meal-grocery-offer__notice mt-3 text-sm text-[#5C6478]" role="status">
        {notice} Add what you need under Groceries.
      </p>
    )
  }

  const selectedItems = items.filter((_, i) => selected.has(i))

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  const handleAdd = () => {
    if (selectedItems.length === 0) return
    setError(null)
    startTransition(async () => {
      const result = await addMealGroceries(selectedItems, source)
      if (!result.success) {
        setError(result.error ?? 'Could not add to groceries.')
        return
      }
      const label =
        result.itemsAdded === 1
          ? '1 item on Groceries'
          : `${result.itemsAdded} items on Groceries`
      setBanner(label)
      onAdded?.(result.itemsAdded)
    })
  }

  return (
    <div className="meal-grocery-offer">
      <div className="meal-grocery-offer__head">
        <div className="flex flex-wrap items-center gap-2">
          <ShoppingBag className="h-3.5 w-3.5 text-primary-900/60" aria-hidden />
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#5C6478]">
            Need from the store?
          </p>
          <AiProcessBadge step="suggest" className="scale-90" />
        </div>
        <button type="button" onClick={() => setDismissed(true)} className="tap-link -mr-2 -mt-2">
          Skip
        </button>
      </div>

      <ul className="meal-grocery-offer__list">
        {items.map((item, i) => (
          <li key={item}>
            <label className="meal-grocery-offer__row">
              <input
                type="checkbox"
                checked={selected.has(i)}
                onChange={() => toggle(i)}
                disabled={isPending}
                className="h-5 w-5 shrink-0 rounded border-[#D4CFC6]"
              />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={handleAdd}
        disabled={isPending || selectedItems.length === 0}
        className="touch-tablet meal-grocery-offer__cta"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Adding…
          </>
        ) : (
          <>
            Add {selectedItems.length} to Groceries
          </>
        )}
      </button>
    </div>
  )
}
