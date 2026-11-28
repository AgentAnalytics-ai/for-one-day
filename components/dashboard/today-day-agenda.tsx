'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { BrandIcon } from '@/components/brand/brand-icon'
import type { TodayScheduleGlance } from '@/app/actions/calendar-actions'
import type { HouseholdScheduleEvent } from '@/lib/calendar-merge'
import { cn } from '@/lib/utils'

const MAX_VISIBLE = 5
const DEFAULT_EVENT_MS = 60 * 60 * 1000

type EventState = 'past' | 'now' | 'upcoming'

function eventState(event: HouseholdScheduleEvent, now: number): EventState {
  if (event.allDay) return 'upcoming'
  const start = Date.parse(event.startsAt)
  const end = event.endsAt ? Date.parse(event.endsAt) : start + DEFAULT_EVENT_MS
  if (now >= end) return 'past'
  if (now >= start) return 'now'
  return 'upcoming'
}

/**
 * Today's household calendar, read-only — sits under the wall photo.
 * Finished events fade; the one happening now is marked.
 */
export function TodayDayAgenda({ glance }: { glance: TodayScheduleGlance | null }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  if (!glance?.success) return null

  const showMember = glance.connectedMembers > 1
  // Drop finished events first when the list is long, so what's next stays visible.
  const all = glance.todayEvents
  const remaining = all.filter((e) => eventState(e, now) !== 'past')
  const visible = (all.length > MAX_VISIBLE ? remaining : all).slice(0, MAX_VISIBLE)
  const hidden = all.length - visible.length

  return (
    <section className="today-agenda kitchen-wall--animate" aria-label="On the calendar today">
      <Link href="/week#today" className="today-agenda__head">
        <span className="today-agenda__label">
          <BrandIcon name="calendar" size="md" />
          On today
        </span>
        {all.length > 0 ? (
          <span className="today-agenda__count">
            {remaining.length === 0 ? 'Done' : `${remaining.length} left`}
          </span>
        ) : null}
        <ChevronRight className="h-4 w-4 text-[#5C6478]/50" aria-hidden />
      </Link>

      {glance.needsConnect ? (
        <a
          href={glance.canConnect ? '/api/calendar/google/connect' : '/upgrade?calendar=pro'}
          className="today-agenda__connect"
        >
          Connect Google Calendar
        </a>
      ) : all.length === 0 ? (
        <p className="today-agenda__empty">Nothing on the calendar</p>
      ) : (
        <ol className="today-agenda__list">
          {visible.map((event) => {
            const state = eventState(event, now)
            return (
              <li
                key={`${event.memberUserId}-${event.id}`}
                className={cn(
                  'today-agenda__event',
                  state === 'past' && 'today-agenda__event--past',
                  state === 'now' && 'today-agenda__event--now'
                )}
              >
                <span
                  className="today-agenda__bar"
                  style={{ backgroundColor: event.displayColor }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="today-agenda__time">
                    {state === 'now' ? 'Now' : event.allDay ? 'All day' : event.timeLabel}
                    {showMember ? ` · ${event.memberName}` : ''}
                  </span>
                  <span className="today-agenda__title">{event.title}</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {hidden > 0 ? (
        <Link href="/week#today" className="today-agenda__more">
          +{hidden} more
        </Link>
      ) : null}
    </section>
  )
}
