'use server'

import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import {
  fetchGoogleCalendarsEvents,
  getGoogleCalendarConfig,
  isRevokedGoogleGrant,
  refreshGoogleAccessToken,
  tokenHasCalendarScope,
} from '@/lib/google-calendar'
import {
  countAgendaEvents,
  pickNextAgendaEvent,
} from '@/lib/calendar-view-utils'
import {
  mergeHouseholdEvents,
  pickNextEventToday,
  type HouseholdScheduleEvent,
} from '@/lib/calendar-merge'
import {
  buildHouseholdDaysAhead,
  getHouseholdDaysAhead,
  getHouseholdWeekDateKeys,
  householdDayRfc3339,
  HOUSEHOLD_TZ,
  SCHEDULE_AGENDA_DAYS,
  toHouseholdDateKey,
  type HouseholdWeekDay,
} from '@/lib/household-dates'
import { householdHasSharedPlan, resolveFamilyId } from '@/lib/household'
import { resolveHouseholdTimezone } from '@/lib/household-timezone'

type ConnectionRow = {
  id: string
  user_id: string
  provider: string
  account_email: string | null
  refresh_token: string
  access_token: string | null
  token_expires_at: string | null
  calendar_id: string
  calendar_ids: string[] | null
  display_color: string
}

function connectionCalendarIds(connection: ConnectionRow): string[] {
  if (connection.calendar_ids && connection.calendar_ids.length > 0) {
    return connection.calendar_ids
  }
  return [connection.calendar_id || 'primary']
}

export type GoogleCalendarStatus = {
  configured: boolean
  connected: boolean
  email: string | null
  canConnect: boolean
  /** Connected row exists but token lacks calendar.readonly — user must reconnect. */
  needsCalendarPermission: boolean
}

export type TodayScheduleGlance = {
  success: boolean
  /** Today's household events — all-day first, then by start time. */
  todayEvents: HouseholdScheduleEvent[]
  nextEvent: HouseholdScheduleEvent | null
  /** First event from today through the 30-day agenda window. */
  nextUpcomingEvent: HouseholdScheduleEvent | null
  nextUpcomingDayLabel: string | null
  todayCount: number
  weekAheadCount: number
  upcomingMonthCount: number
  connectedMembers: number
  householdMembers: number
  needsConnect: boolean
  /** Pro (or lifetime) — can start Google OAuth from Today. */
  canConnect: boolean
  error?: string
}

export type WeekScheduleData = {
  success: boolean
  eventsByDate: Record<string, HouseholdScheduleEvent[]>
  agendaDays: HouseholdWeekDay[]
  connectedMembers: number
  householdMembers: number
  error?: string
}

function scheduleFetchBounds(timeZone: string): { timeMin: string; timeMax: string } {
  const weekKeys = getHouseholdWeekDateKeys(new Date(), timeZone)
  const agendaKeys = getHouseholdDaysAhead(SCHEDULE_AGENDA_DAYS, new Date(), timeZone)
  const keys = [...weekKeys, ...agendaKeys].sort()
  return {
    timeMin: householdDayRfc3339(keys[0], 'start', timeZone),
    timeMax: householdDayRfc3339(keys[keys.length - 1], 'end', timeZone),
  }
}

async function getValidGoogleAccessToken(
  admin: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  connection: ConnectionRow
): Promise<string> {
  const expiresAt = connection.token_expires_at
    ? new Date(connection.token_expires_at).getTime()
    : 0
  const stillValid =
    connection.access_token && expiresAt > Date.now() + 60_000

  if (stillValid && connection.access_token) {
    return connection.access_token
  }

  const refreshed = await refreshGoogleAccessToken(connection.refresh_token)
  const tokenExpiresAt = new Date(
    Date.now() + refreshed.expires_in * 1000
  ).toISOString()

  await admin
    .from('calendar_connections')
    .update({
      access_token: refreshed.access_token,
      token_expires_at: tokenExpiresAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', connection.id)

  return refreshed.access_token
}

async function fetchHouseholdGoogleEvents(): Promise<{
  events: HouseholdScheduleEvent[]
  connectedMembers: number
  householdMembers: number
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { events: [], connectedMembers: 0, householdMembers: 0, error: 'Not authenticated' }
  }

  const familyId = await resolveFamilyId(supabase, user.id)
  if (!familyId) {
    return { events: [], connectedMembers: 0, householdMembers: 0 }
  }

  const timeZone = await resolveHouseholdTimezone(supabase, familyId)

  const admin = createServiceRoleClient()
  if (!admin) {
    return {
      events: [],
      connectedMembers: 0,
      householdMembers: 0,
      error: 'Server misconfigured',
    }
  }

  const { data: members } = await admin
    .from('family_members')
    .select('user_id, role')
    .eq('family_id', familyId)

  const memberIds = (members ?? []).map((m) => m.user_id)
  if (memberIds.length === 0) {
    return { events: [], connectedMembers: 0, householdMembers: 0 }
  }

  const { data: profiles } = await admin
    .from('profiles')
    .select('user_id, full_name')
    .in('user_id', memberIds)

  const nameByUser = new Map(
    (profiles ?? []).map((p) => [p.user_id, p.full_name || 'Member'])
  )

  const { data: connections } = await admin
    .from('calendar_connections')
    .select(
      'id, user_id, provider, account_email, refresh_token, access_token, token_expires_at, calendar_id, calendar_ids, display_color'
    )
    .in('user_id', memberIds)
    .eq('provider', 'google')

  const googleConnections = (connections ?? []) as ConnectionRow[]
  if (googleConnections.length === 0) {
    return {
      events: [],
      connectedMembers: 0,
      householdMembers: memberIds.length,
    }
  }

  const { timeMin, timeMax } = scheduleFetchBounds(timeZone)
  const batches: Array<{
    memberUserId: string
    memberName: string
    displayColor: string
    events: Awaited<ReturnType<typeof fetchGoogleCalendarsEvents>>
  }> = []
  let revokedCount = 0

  for (const connection of googleConnections) {
    try {
      const accessToken = await getValidGoogleAccessToken(admin, connection)
      const events = await fetchGoogleCalendarsEvents(
        accessToken,
        connectionCalendarIds(connection),
        timeMin,
        timeMax,
        timeZone
      )
      batches.push({
        memberUserId: connection.user_id,
        memberName: nameByUser.get(connection.user_id) || 'Member',
        displayColor: connection.display_color,
        events,
      })
    } catch (error) {
      if (isRevokedGoogleGrant(error)) {
        await admin.from('calendar_connections').delete().eq('id', connection.id)
        revokedCount += 1
        console.warn(
          `Google Calendar access expired for user ${connection.user_id} — connection removed; reconnect in Settings.`
        )
        continue
      }
      console.error(`Calendar fetch failed for user ${connection.user_id}:`, error)
    }
  }

  return {
    events: mergeHouseholdEvents(batches, timeZone),
    connectedMembers: googleConnections.length - revokedCount,
    householdMembers: memberIds.length,
  }
}

export async function getGoogleCalendarStatus(): Promise<GoogleCalendarStatus> {
  const configured = Boolean(getGoogleCalendarConfig())

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return {
        configured,
        connected: false,
        email: null,
        canConnect: false,
        needsCalendarPermission: false,
      }
    }

    const canConnect = await householdHasSharedPlan(supabase, user.id)
    const admin = createServiceRoleClient()
    if (!admin) {
      return {
        configured,
        connected: false,
        email: null,
        canConnect,
        needsCalendarPermission: false,
      }
    }

    const { data } = await admin
      .from('calendar_connections')
      .select('id, account_email, refresh_token')
      .eq('user_id', user.id)
      .eq('provider', 'google')
      .maybeSingle()

    let needsCalendarPermission = false
    let connected = Boolean(data)
    if (data?.refresh_token) {
      try {
        const refreshed = await refreshGoogleAccessToken(data.refresh_token)
        needsCalendarPermission = !tokenHasCalendarScope(refreshed.scope)
      } catch (error) {
        if (isRevokedGoogleGrant(error)) {
          await admin.from('calendar_connections').delete().eq('id', data.id)
          connected = false
        } else {
          needsCalendarPermission = true
        }
      }
    }

    return {
      configured,
      connected,
      email: connected ? data?.account_email ?? null : null,
      canConnect,
      needsCalendarPermission,
    }
  } catch (error) {
    console.error('getGoogleCalendarStatus error:', error)
    return {
      configured,
      connected: false,
      email: null,
      canConnect: false,
      needsCalendarPermission: false,
    }
  }
}

export async function getTodayScheduleGlance(): Promise<TodayScheduleGlance> {
  const empty: TodayScheduleGlance = {
    success: true,
    todayEvents: [],
    nextEvent: null,
    nextUpcomingEvent: null,
    nextUpcomingDayLabel: null,
    todayCount: 0,
    weekAheadCount: 0,
    upcomingMonthCount: 0,
    connectedMembers: 0,
    householdMembers: 0,
    needsConnect: true,
    canConnect: false,
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const familyId = user ? await resolveFamilyId(supabase, user.id) : null
    const timeZone = familyId
      ? await resolveHouseholdTimezone(supabase, familyId)
      : HOUSEHOLD_TZ
    const todayKey = toHouseholdDateKey(new Date(), timeZone)
    const agendaDays = buildHouseholdDaysAhead(SCHEDULE_AGENDA_DAYS, new Date(), timeZone)
    const canConnect = user ? await householdHasSharedPlan(supabase, user.id) : false

    const { events, connectedMembers, householdMembers, error } =
      await fetchHouseholdGoogleEvents()

    if (error) {
      return { ...empty, success: false, canConnect, error }
    }

    const eventsByDate: Record<string, HouseholdScheduleEvent[]> = {}
    for (const event of events) {
      if (!eventsByDate[event.dateKey]) {
        eventsByDate[event.dateKey] = []
      }
      eventsByDate[event.dateKey].push(event)
    }

    const todayEvents = events
      .filter((e) => e.dateKey === todayKey)
      .sort((a, b) =>
        a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : a.startsAt.localeCompare(b.startsAt)
      )
    const nextEvent = pickNextEventToday(events, todayKey)
    const nextUpcoming = pickNextAgendaEvent(agendaDays, eventsByDate)
    const weekKeys = getHouseholdWeekDateKeys(new Date(), timeZone).filter((key) => key >= todayKey)

    return {
      success: true,
      todayEvents,
      nextEvent,
      nextUpcomingEvent: nextUpcoming?.event ?? null,
      nextUpcomingDayLabel: nextUpcoming
        ? nextUpcoming.day.isToday
          ? 'Today'
          : `${nextUpcoming.day.weekdayShort} ${nextUpcoming.day.dateNum}`
        : null,
      todayCount: todayEvents.length,
      weekAheadCount: events.filter((e) => weekKeys.includes(e.dateKey)).length,
      upcomingMonthCount: countAgendaEvents(agendaDays, eventsByDate),
      connectedMembers,
      householdMembers,
      needsConnect: connectedMembers === 0,
      canConnect,
    }
  } catch (error) {
    console.error('getTodayScheduleGlance error:', error)
    return empty
  }
}

export const getCachedTodayScheduleGlance = cache(getTodayScheduleGlance)

export async function getWeekScheduleData(): Promise<WeekScheduleData> {
  const empty: WeekScheduleData = {
    success: true,
    eventsByDate: {},
    agendaDays: buildHouseholdDaysAhead(SCHEDULE_AGENDA_DAYS),
    connectedMembers: 0,
    householdMembers: 0,
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const familyId = user ? await resolveFamilyId(supabase, user.id) : null
    const timeZone = familyId
      ? await resolveHouseholdTimezone(supabase, familyId)
      : HOUSEHOLD_TZ
    const agendaDays = buildHouseholdDaysAhead(SCHEDULE_AGENDA_DAYS, new Date(), timeZone)

    const { events, connectedMembers, householdMembers, error } =
      await fetchHouseholdGoogleEvents()

    if (error) {
      return { ...empty, agendaDays, success: false, error }
    }

    const eventsByDate: Record<string, HouseholdScheduleEvent[]> = {}
    for (const event of events) {
      if (!eventsByDate[event.dateKey]) {
        eventsByDate[event.dateKey] = []
      }
      eventsByDate[event.dateKey].push(event)
    }

    return {
      success: true,
      eventsByDate,
      agendaDays,
      connectedMembers,
      householdMembers,
    }
  } catch (error) {
    console.error('getWeekScheduleData error:', error)
    return empty
  }
}

export const getCachedWeekScheduleData = cache(getWeekScheduleData)
