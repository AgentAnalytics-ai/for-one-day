'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { Check, Loader2, Plus } from 'lucide-react'
import {
  addShoppingItems,
  getListPageData,
  toggleListItem,
  type ListItem,
} from '@/app/actions/list-actions'
import { splitItems } from '@/lib/today-intent'
import { cn } from '@/lib/utils'

type GroceryRunPanelProps = {
  canEdit: boolean
  /** Items typed into the ask line, e.g. "milk and eggs". */
  initialDraft?: string
  onCountChange?: (openCount: number) => void
}

/**
 * Grocery run — check items off in the store, add what's missing. Full list lives on Lists.
 */
export function GroceryRunPanel({ canEdit, initialDraft = '', onCountChange }: GroceryRunPanelProps) {
  const [items, setItems] = useState<ListItem[] | null>(null)
  const [draft, setDraft] = useState(initialDraft)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    getListPageData().then((result) => {
      if (cancelled) return
      if (!result.success) {
        setError(result.error ?? 'Could not load groceries.')
        setItems([])
        return
      }
      setItems(result.shopping.filter((i) => !i.done))
    })
    return () => {
      cancelled = true
    }
  }, [])

  const open = items ?? []

  const checkOff = (item: ListItem) => {
    setError(null)
    setItems((prev) => (prev ?? []).filter((i) => i.id !== item.id))
    onCountChange?.(open.length - 1)
    startTransition(async () => {
      const result = await toggleListItem(item.id, true)
      if (!result.success) {
        setItems((prev) => [...(prev ?? []), item].sort((a, b) => a.sortOrder - b.sortOrder))
        onCountChange?.(open.length)
        setError(result.error ?? 'Could not update. Try again.')
      }
    })
  }

  const addDraft = () => {
    const titles = splitItems(draft)
    if (titles.length === 0) return
    setError(null)
    startTransition(async () => {
      const result = await addShoppingItems(titles)
      if (!result.success) {
        setError(result.error ?? 'Could not add. Try again.')
        return
      }
      setDraft('')
      const refreshed = await getListPageData()
      if (refreshed.success) {
        const next = refreshed.shopping.filter((i) => !i.done)
        setItems(next)
        onCountChange?.(next.length)
      }
    })
  }

  return (
    <article className="today-glance-card kw-dinner-glance-card kitchen-wall--animate p-4 sm:p-5 lg:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="section-label">Grocery run</p>
        <Link href="/lists#groceries" className="tap-link -my-2 -mr-2">
          Full list →
        </Link>
      </div>

      <p className="glance-card-title font-serif font-medium text-primary-900">
        {items === null
          ? 'Loading groceries…'
          : open.length === 0
            ? 'Nothing on the list'
            : open.length === 1
              ? '1 thing to get'
              : `${open.length} things to get`}
      </p>
      {open.length > 0 && canEdit ? (
        <p className="glance-card-detail mt-1 text-[#5C6478]">Tap an item as it goes in the cart.</p>
      ) : null}

      {items === null ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-[#5C6478]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          One moment…
        </p>
      ) : open.length > 0 ? (
        <ul className="grocery-run__list mt-4">
          {open.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => checkOff(item)}
                disabled={!canEdit}
                className="grocery-run__row"
              >
                <span className="grocery-run__check" aria-hidden>
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-left">{item.title}</span>
                <span className="sr-only">— mark as got it</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {canEdit ? (
        <form
          className="mt-4 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addDraft()
          }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add milk, eggs…"
            disabled={isPending}
            className="field-input min-h-12 flex-1 rounded-full px-4"
            autoComplete="off"
            aria-label="Add to groceries"
          />
          <button
            type="submit"
            disabled={isPending || !draft.trim()}
            className={cn(
              'touch-tablet inline-flex min-h-12 items-center gap-1.5 rounded-full bg-primary-900 px-4 text-sm font-medium text-white transition-colors hover:bg-primary-950 disabled:opacity-50'
            )}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
            Add
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-[#5C6478]">Pro unlocks shared lists for your home.</p>
      )}

      {error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  )
}
