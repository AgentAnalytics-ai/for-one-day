'use client'

import { useEffect, useState, useTransition } from 'react'
import { Check, Loader2, Plus } from 'lucide-react'
import { askKitchenQuestion, type KitchenAnswerResult } from '@/app/actions/kitchen-answer-actions'
import { addShoppingItems } from '@/app/actions/list-actions'

/** Same question twice in a session costs one credit, not two. */
const answerCache = new Map<string, KitchenAnswerResult>()

type KitchenAnswerCardProps = {
  question: string
  /** Pulled from the question on-device — offered if the AI can't answer. */
  fallbackItem?: string
  /** Already answered by Luna on the ask line — shown as-is, no second call. */
  preset?: { answer: string; groceryItems: string[] }
  canAddGroceries: boolean
  onGroceriesAdded?: (count: number) => void
}

export function KitchenAnswerCard({
  question,
  fallbackItem,
  preset,
  canAddGroceries,
  onGroceriesAdded,
}: KitchenAnswerCardProps) {
  const key = question.trim().toLowerCase()
  const [result, setResult] = useState<KitchenAnswerResult | null>(() =>
    preset ? { success: true, inScope: true, ...preset } : (answerCache.get(key) ?? null)
  )
  const [added, setAdded] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [isAdding, startAdding] = useTransition()

  useEffect(() => {
    if (preset || answerCache.has(key)) return
    let cancelled = false
    askKitchenQuestion(question).then((next) => {
      if (next.success) answerCache.set(key, next)
      if (!cancelled) setResult(next)
    })
    return () => {
      cancelled = true
    }
  }, [key, question, preset])

  const declined = result?.success === true && !result.inScope
  const aiItems = result?.success && result.inScope ? result.groceryItems : []
  const items = aiItems.length > 0 ? aiItems : result && !declined && fallbackItem ? [fallbackItem] : []

  const addItems = () => {
    setAddError(null)
    startAdding(async () => {
      const res = await addShoppingItems(items)
      if (!res.success) {
        setAddError(res.error ?? 'Couldn’t add — try again.')
        return
      }
      setAdded(true)
      onGroceriesAdded?.(res.itemsAdded)
    })
  }

  return (
    <article className="kitchen-answer kitchen-wall--animate" aria-live="polite">
      <p className="kitchen-answer__question">{question}</p>

      {!result ? (
        <p className="kitchen-answer__body kitchen-answer__body--muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Thinking…
        </p>
      ) : result.success && result.inScope ? (
        <p className="kitchen-answer__body">{result.answer}</p>
      ) : result.success ? (
        <p className="kitchen-answer__body kitchen-answer__body--muted">
          That’s outside the kitchen — I help with cooking, food, groceries and today.
        </p>
      ) : (
        <p className="kitchen-answer__body kitchen-answer__body--muted">{result.error}</p>
      )}

      {result && items.length > 0 && canAddGroceries ? (
        <div className="kitchen-answer__actions">
          {added ? (
            <span className="kitchen-answer__added">
              <Check className="h-4 w-4" aria-hidden />
              Added to groceries
            </span>
          ) : (
            <button type="button" onClick={addItems} disabled={isAdding} className="kitchen-answer__add">
              {isAdding ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
              Add {items.join(', ').toLowerCase()} to groceries
            </button>
          )}
          {addError ? (
            <span className="text-sm text-red-700" role="alert">
              {addError}
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
