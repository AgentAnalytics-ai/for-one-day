'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const DISMISS_KEY = 'fod_kitchen_setup_dismissed'

export type KitchenSetupStatus = {
  calendarConnected: boolean
  partnerJoined: boolean
  dinnersPlanned: number
  canInvite: boolean
  canConnectCalendar: boolean
}

/**
 * Calm first-run checklist for household #1 — hides when done or dismissed.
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
  const allDone = status.calendarConnected && status.partnerJoined && dinnerDone
  if (dismissed || allDone) return null

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
    setDismissed(true)
  }

  const steps: Array<{
    id: string
    done: boolean
    label: string
    detail: string
    href?: string
  }> = [
    {
      id: 'calendar',
      done: status.calendarConnected,
      label: 'Connect Google Calendar',
      detail: 'See today on the wall',
      href: status.calendarConnected
        ? undefined
        : status.canConnectCalendar
          ? '/api/calendar/google/connect'
          : '/upgrade?calendar=pro',
    },
    {
      id: 'partner',
      done: status.partnerJoined,
      label: 'Invite your partner',
      detail: 'One Pro for the home',
      href: status.partnerJoined || !status.canInvite ? undefined : '/settings#household',
    },
    {
      id: 'dinners',
      done: dinnerDone,
      label: 'Plan 3 dinners',
      detail:
        status.dinnersPlanned >= 3
          ? 'This week is lined up'
          : `${status.dinnersPlanned} of 3 this week`,
      href: dinnerDone ? undefined : '/week#today',
    },
  ]

  return (
    <section className="kitchen-setup kitchen-wall--animate" aria-label="Get your kitchen ready">
      <div className="kitchen-setup__head">
        <div>
          <p className="kitchen-setup__label">Get your kitchen ready</p>
          <p className="kitchen-setup__intro">Three steps so the wall works for both of you.</p>
        </div>
        <button type="button" onClick={dismiss} className="kitchen-setup__dismiss" aria-label="Dismiss">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ol className="kitchen-setup__steps">
        {steps.map((step) => {
          const body = (
            <>
              <span className={cn('kitchen-setup__check', step.done && 'kitchen-setup__check--done')}>
                {step.done ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="kitchen-setup__step-label">{step.label}</span>
                <span className="kitchen-setup__step-detail">{step.detail}</span>
              </span>
            </>
          )
          return (
            <li key={step.id}>
              {step.href && !step.done ? (
                step.href.startsWith('/api/') ? (
                  <a href={step.href} className="kitchen-setup__step">
                    {body}
                  </a>
                ) : (
                  <Link href={step.href} className="kitchen-setup__step">
                    {body}
                  </Link>
                )
              ) : (
                <div className="kitchen-setup__step kitchen-setup__step--static">{body}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
