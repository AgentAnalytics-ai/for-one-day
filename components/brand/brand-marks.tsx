import { cn } from '@/lib/utils'

/**
 * Clean vector marks for chrome that must stay transparent —
 * Home / Groceries / Week tabs + Luna ask spark.
 * (Recraft PNGs kept for menus; tabs need perfect alpha + square optics.)
 */

type MarkProps = { className?: string; title?: string }

export function MarkHome({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M8 14.5 L16 7.5 L24 14.5 V24.5a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V14.5z"
        fill="none"
        stroke="#102A43"
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="16" cy="15" r="3.1" fill="#D97706" />
    </svg>
  )
}

export function MarkBasket({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M9 13.5h14l-1.2 10.2a2 2 0 0 1-2 1.8H12.2a2 2 0 0 1-2-1.8L9 13.5z"
        fill="none"
        stroke="#102A43"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 13.5c0-3.2 2-5.5 4.5-5.5s4.5 2.3 4.5 5.5"
        fill="none"
        stroke="#102A43"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="17.5" r="2.6" fill="#D97706" />
      <path d="M12 19.5h8" stroke="#5C6478" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function MarkWeek({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={cn('brand-mark', className)} aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect
          key={i}
          x={4 + i * 3.6}
          y="8"
          width="2.4"
          height="16"
          rx="1.2"
          fill={i === 3 ? '#D97706' : '#102A43'}
        />
      ))}
    </svg>
  )
}

/** Luna ask mark — amber spark + navy moment dot (no PNG plate). */
export function MarkSpark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M16 5.5c.55 3.4 2.6 5.45 6 6-3.4.55-5.45 2.6-6 6-.55-3.4-2.6-5.45-6-6 3.4-.55 5.45-2.6 6-6z"
        fill="#D97706"
      />
      <circle cx="22.5" cy="22.5" r="2.4" fill="#102A43" />
    </svg>
  )
}
