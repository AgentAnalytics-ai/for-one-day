import type { HouseholdScheduleEvent } from '@/lib/calendar-merge'
import type { HouseholdWeekDay } from '@/lib/household-dates'

export type ScheduleViewMode = 'week' | 'month'

export function parseScheduleViewMode(value: string | undefined): ScheduleViewMode {
  return value === 'month' ? 'month' : 'week'
}

/** First upcoming event in the agenda window (today onward). */
export function pickNextAgendaEvent(
  days: HouseholdWeekDay[],
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
): { day: HouseholdWeekDay; event: HouseholdScheduleEvent } | null {
  for (const day of days) {
    const events = eventsByDate[day.dateKey] ?? []
    if (events.length > 0) {
      return { day, event: events[0] }
    }
  }
  return null
}

/** Days from the agenda that have at least one event. */
export function agendaDaysWithEvents(
  days: HouseholdWeekDay[],
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
): HouseholdWeekDay[] {
  return days.filter((day) => (eventsByDate[day.dateKey]?.length ?? 0) > 0)
}

export function countAgendaEvents(
  days: HouseholdWeekDay[],
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
): number {
  return days.reduce((sum, day) => sum + (eventsByDate[day.dateKey]?.length ?? 0), 0)
}

/** Plain label for a quiet stretch before the next event day. */
export function formatScheduleQuietUntil(day: HouseholdWeekDay): string {
  if (day.isToday) return 'Quiet today'
  return `Quiet until ${day.weekdayShort} ${day.dateNum}`
}
