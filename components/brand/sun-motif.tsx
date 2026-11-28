import type { SVGProps } from 'react'
import { cn } from '@/lib/utils'

export interface SunMotifProps extends SVGProps<SVGSVGElement> {
  /** Gentle float + soft glow (honors prefers-reduced-motion). */
  animated?: boolean
  /** Evening — navy sun dipping below orange horizon lines. */
  tone?: 'day' | 'evening'
}

/**
 * SunMotif — standalone sunrise mark (no tile) for hero / headers / brand moments.
 */
export function SunMotif({ animated = false, tone = 'day', className, ...props }: SunMotifProps) {
  const isEvening = tone === 'evening'
  const sunFill = isEvening ? '#102A43' : '#D97706'
  const sunCy = isEvening ? 22 : 16
  const line = isEvening ? '#D97706' : '#102A43'
  const lineSoft = isEvening ? '#EA580C' : '#102A43'
  const lineSoftOpacity = isEvening ? 0.7 : 0.55

  const svg = (
    <svg viewBox="0 0 48 32" aria-hidden="true" className={className} {...props}>
      <circle
        cx="24"
        cy={sunCy}
        r="5"
        fill={sunFill}
        style={{ transition: 'fill 0.8s ease, cy 0.8s ease' }}
      />
      <path
        d="M10 20.5h28"
        stroke={line}
        strokeWidth="2.2"
        strokeLinecap="round"
        style={{ transition: 'stroke 0.8s ease' }}
      />
      <path
        d="M14 24h20"
        stroke={lineSoft}
        strokeOpacity={lineSoftOpacity}
        strokeWidth="1.6"
        strokeLinecap="round"
        style={{ transition: 'stroke 0.8s ease, stroke-opacity 0.8s ease' }}
      />
    </svg>
  )

  if (!animated) return svg

  return (
    <span className={cn('sun-motif--animate inline-flex shrink-0 will-change-transform')} aria-hidden>
      {svg}
    </span>
  )
}

