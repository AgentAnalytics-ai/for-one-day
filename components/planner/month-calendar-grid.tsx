'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { HouseholdScheduleEvent } from '@/lib/calendar-merge'
import {
  buildHouseholdMonthGrid,
  householdMonthLabel,
  toHouseholdDateKey,
  type HouseholdMonthCell,
} from '@/lib/household-dates'

type MonthCalendarGridProps = {
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
  agendaEndDateKey: string
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function parseDateKey(key: string): { year: number; month: number } {
  const [year, month] = key.split('-').map(Number)
  return { year, month }
}

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1, 12, 0, 0))
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 }
}

export function MonthCalendarGrid({ eventsByDate, agendaEndDateKey }: MonthCalendarGridProps) {
  const todayKey = toHouseholdDateKey(new Date())
  const initial = parseDateKey(todayKey)
  const [cursor, setCursor] = useState(initial)

  const cells = useMemo(
    () => buildHouseholdMonthGrid(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  )

  const agendaEnd = parseDateKey(agendaEndDateKey)
  const canGoPrev =
    cursor.year > initial.year || (cursor.year === initial.year && cursor.month > initial.month)
  const canGoNext =
    cursor.year < agendaEnd.year ||
    (cursor.year === agendaEnd.year && cursor.month < agendaEnd.month)

  return (
    <section className="month-calendar-grid surface-card overflow-hidden" aria-label="Month calendar">
      <div className="flex items-center justify-between gap-3 border-b border-[#E7E2DA]/80 px-4 py-3 sm:px-5">
        <h3 className="font-serif text-lg font-medium text-primary-900 sm:text-xl">
          {householdMonthLabel(cursor.year, cursor.month)}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCursor((c) => shiftMonth(c.year, c.month, -1))}
            disabled={!canGoPrev}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E2DA] text-primary-900 transition-colors hover:bg-[#FAF7F2] disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(initial)}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#5C6478] hover:bg-[#FAF7F2] hover:text-primary-900"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCursor((c) => shiftMonth(c.year, c.month, 1))}
            disabled={!canGoNext}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E2DA] text-primary-900 transition-colors hover:bg-[#FAF7F2] disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-[#E7E2DA]/80 bg-[#FAF7F2]/60">
        {WEEKDAY_HEADERS.map((label) => (
          <div
            key={label}
            className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C6478]"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((cell) => (
          <MonthCell key={cell.dateKey} cell={cell} events={eventsByDate[cell.dateKey] ?? []} />
        ))}
      </div>
    </section>
  )
}

function MonthCell({
  cell,
  events,
}: {
  cell: HouseholdMonthCell
  events: HouseholdScheduleEvent[]
}) {
  const visibleEvents = events.slice(0, 2)
  const overflow = events.length - visibleEvents.length

  return (
    <div
      className={`min-h-[4.75rem] border-b border-r border-[#E7E2DA]/60 p-1 sm:min-h-[5.5rem] sm:p-1.5 ${
        cell.inMonth ? (cell.isToday ? 'bg-primary-50/50' : 'bg-white/80') : 'bg-[#FAF7F2]/50'
      } ${cell.isPast ? 'opacity-70' : ''}`}
    >
      <div className="mb-1 flex items-center justify-between gap-1">
        <span
          className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full text-xs font-semibold ${
            cell.isToday
              ? 'bg-primary-900 text-white'
              : cell.inMonth
                ? 'text-primary-900'
                : 'text-[#5C6478]/50'
          }`}
        >
          {cell.dateNum}
        </span>
        {events.length > 0 ? (
          <span className="text-[10px] font-medium text-[#5C6478]/70">{events.length}</span>
        ) : null}
      </div>

      <ul className="space-y-0.5">
        {visibleEvents.map((event) => (
          <li key={event.id}>
            {event.htmlLink ? (
              <a
                href={event.htmlLink}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate rounded px-1 py-0.5 text-[10px] font-medium text-primary-900 hover:bg-[#FAF7F2]"
                style={{ boxShadow: `inset 3px 0 0 ${event.displayColor}` }}
                title={`${event.timeLabel} · ${event.title}`}
              >
                {event.title}
              </a>
            ) : (
              <div
                className="truncate rounded px-1 py-0.5 text-[10px] font-medium text-primary-900"
                style={{ boxShadow: `inset 3px 0 0 ${event.displayColor}` }}
                title={event.title}
              >
                {event.title}
              </div>
            )}
          </li>
        ))}
        {overflow > 0 ? (
          <li className="px-1 text-[10px] font-medium text-[#5C6478]">+{overflow}</li>
        ) : null}
      </ul>
    </div>
  )
}
