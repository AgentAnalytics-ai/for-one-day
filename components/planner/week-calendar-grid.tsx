import type { HouseholdScheduleEvent } from '@/lib/calendar-merge'
import type { HouseholdWeekDay } from '@/lib/household-dates'

type WeekCalendarGridProps = {
  days: HouseholdWeekDay[]
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
  calendarConnected: boolean
}

export function WeekCalendarGrid({ days, eventsByDate, calendarConnected }: WeekCalendarGridProps) {
  const orderedDays = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey))

  return (
    <section
      className="week-calendar-grid surface-card overflow-hidden"
      aria-label="Schedule from Google Calendar"
    >
      <div className="grid grid-cols-7 border-b border-[#E7E2DA]/80 bg-[#FAF7F2]/60">
        {orderedDays.map((day) => (
          <div
            key={day.dateKey}
            className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C6478]"
          >
            {day.isToday ? 'Today' : day.weekdayShort}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 divide-x divide-[#E7E2DA]/60">
        {orderedDays.map((day) => {
          const events = eventsByDate[day.dateKey] ?? []
          const visibleEvents = events.slice(0, 3)
          const overflow = events.length - visibleEvents.length

          return (
            <div
              key={day.dateKey}
              className={`min-h-[5.5rem] border-b border-[#E7E2DA]/60 p-1.5 sm:min-h-[6.5rem] sm:p-2 ${
                day.isToday ? 'bg-primary-50/50' : day.isPast ? 'bg-[#FAF7F2]/40' : 'bg-white/80'
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-1">
                <span
                  className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full text-xs font-semibold ${
                    day.isToday
                      ? 'bg-primary-900 text-white'
                      : day.isPast
                        ? 'text-[#5C6478]/60'
                        : 'text-primary-900'
                  }`}
                >
                  {day.dateNum}
                </span>
                {events.length > 0 ? (
                  <span className="text-[10px] font-medium text-[#5C6478]/70">{events.length}</span>
                ) : null}
              </div>

              <ul className="space-y-1">
                {visibleEvents.map((event) => (
                  <li key={event.id}>
                    {event.htmlLink ? (
                      <a
                        href={event.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate rounded-md border border-[#E7E2DA]/80 bg-white px-1.5 py-0.5 text-[10px] font-medium leading-tight text-primary-900 hover:border-[#D4CFC6] sm:text-[11px]"
                        style={{ borderLeftWidth: 3, borderLeftColor: event.displayColor }}
                        title={event.title}
                      >
                        <span className="block truncate">{event.title}</span>
                        <span className="block truncate text-[9px] font-normal text-[#5C6478] sm:text-[10px]">
                          {event.timeLabel}
                        </span>
                      </a>
                    ) : (
                      <div
                        className="truncate rounded-md border border-[#E7E2DA]/80 bg-white px-1.5 py-0.5 text-[10px] font-medium leading-tight text-primary-900 sm:text-[11px]"
                        style={{ borderLeftWidth: 3, borderLeftColor: event.displayColor }}
                        title={event.title}
                      >
                        <span className="block truncate">{event.title}</span>
                      </div>
                    )}
                  </li>
                ))}
                {overflow > 0 ? (
                  <li className="px-1 text-[10px] font-medium text-[#5C6478]">+{overflow} more</li>
                ) : null}
              </ul>

              {calendarConnected && events.length === 0 && !day.isPast ? (
                <p className="mt-1 hidden text-[10px] text-[#5C6478]/50 sm:block">Open</p>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
