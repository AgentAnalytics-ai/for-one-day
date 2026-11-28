import { cn } from '@/lib/utils'

/**
 * One brand family for the tab pill — same stroke, same amber moment.
 * Home is the reference; Groceries + Week match its weight and accent.
 */

type MarkProps = { className?: string }

const STROKE = '#102A43'
const AMBER = '#D97706'
const MUTED = '#5C6478'

export function MarkHome({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M7.5 14.2 L16 6.8 L24.5 14.2 V24a2.2 2.2 0 0 1-2.2 2.2H9.7A2.2 2.2 0 0 1 7.5 24V14.2z"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="16" cy="15.2" r="3.2" fill={AMBER} />
    </svg>
  )
}

export function MarkBasket({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('brand-mark', className)} aria-hidden>
      {/* Same optical weight as Home: navy frame + amber moment */}
      <path
        d="M10.5 12.5c0-3.4 2.4-5.7 5.5-5.7s5.5 2.3 5.5 5.7"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M8.5 13.2h15l-1.15 10.4A2.1 2.1 0 0 1 20.3 25.5h-8.6a2.1 2.1 0 0 1-2.05-1.9L8.5 13.2z"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="17.8" r="3" fill={AMBER} />
      <path d="M11.5 20.2h9" stroke={MUTED} strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function MarkWeek({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('brand-mark', className)} aria-hidden>
      {/* Framed like Home — rounded container, amber “today” bar */}
      <rect
        x="5.5"
        y="7.5"
        width="21"
        height="17"
        rx="3.5"
        stroke={STROKE}
        strokeWidth="2.5"
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x={8.2 + i * 3.5}
          y="11"
          width="2.2"
          height="10"
          rx="1.1"
          fill={i === 2 ? AMBER : STROKE}
        />
      ))}
    </svg>
  )
}

/** Settings — same family as Home: navy outline + amber hub, true transparent. */
export function MarkGear({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M16 3.8 L18.66 4.09 L19.6 7.32 L22.54 5.7 L24.63 7.37 L26.3 9.46 L24.68 12.4 L27.91 13.34 L28.2 16 L27.91 18.66 L24.68 19.6 L26.3 22.54 L24.63 24.63 L22.54 26.3 L19.6 24.68 L18.66 27.91 L16 28.2 L13.34 27.91 L12.4 24.68 L9.46 26.3 L7.37 24.63 L5.7 22.54 L7.32 19.6 L4.09 18.66 L3.8 16 L4.09 13.34 L7.32 12.4 L5.7 9.46 L7.37 7.37 L9.46 5.7 L12.4 7.32 L13.34 4.09 Z"
        stroke={STROKE}
        strokeWidth="2.35"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="3.2" fill={AMBER} />
    </svg>
  )
}

/** Luna ask mark — amber spark + navy moment dot. */
export function MarkSpark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={cn('brand-mark', className)} aria-hidden>
      <path
        d="M16 5.5c.55 3.4 2.6 5.45 6 6-3.4.55-5.45 2.6-6 6-.55-3.4-2.6-5.45-6-6 3.4-.55 5.45-2.6 6-6z"
        fill={AMBER}
      />
      <circle cx="22.5" cy="22.5" r="2.4" fill={STROKE} />
    </svg>
  )
}
