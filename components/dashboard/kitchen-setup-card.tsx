'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'

const DISMISS_KEY = 'fod_kitchen_setup_dismissed'

export type KitchenSetupStatus = {
  calendarConnected: boolean
  partnerJoined: boolean
  dinnersPlanned: number
  canInvite: boolean
  canConnectCalendar: boolean
}

/**
 * After dinners exist — quiet next steps only (partner, then calendar).
 * Dinner is already the spotlighted row below; no second “Start here”.
 */
export function KitchenSetupCard({ status }: { status: KitchenSetupStatus }) {
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === '1')
    } catch {
      setDismissed(false)
    }
  }, [])

  const dinnerDone = status.dinnersPlanned >= 3
  const coreDone = dinnerDone && status.partnerJoined
  // Don’t compete with Dinner & meals while dinners are still the job.
  if (dismissed || !dinnerDone || (coreDone && status.calendarConnected)) return null

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
    setDismissed(true)
  }

  let label: string
  let detail: string
  let href: string | undefined

  if (!status.partnerJoined) {
    label = 'Next'
    detail = 'Invite your partner so you share the same wall'
    href = status.canInvite ? '/settings#household' : undefined
  } else {
    label = 'Optional'
    detail = 'Connect Google to see what’s on today'
    href = status.canConnectCalendar
      ? '/api/calendar/google/connect'
      : '/upgrade?calendar=pro'
  }

  const body = (
    <>
      <span className="kitchen-setup__pill">{label}</span>
      <span className="kitchen-setup__line">{detail}</span>
    </>
  )

  return (
    <div className="kitchen-setup kitchen-setup--bar kitchen-wall--animate" role="status">
      {href ? (
        href.startsWith('/api/') ? (
          <a href={href} className="kitchen-setup__bar-link">
            {body}
          </a>
        ) : (
          <Link href={href} className="kitchen-setup__bar-link">
            {body}
          </Link>
        )
      ) : (
        <p className="kitchen-setup__bar-link kitchen-setup__bar-link--static">{body}</p>
      )}
      <button type="button" onClick={dismiss} className="kitchen-setup__dismiss" aria-label="Dismiss">
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  )
}
