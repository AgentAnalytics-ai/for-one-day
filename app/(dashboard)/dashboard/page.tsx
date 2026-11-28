import { createClient } from '@/lib/supabase/server'
import { TodayGlanceHub } from '@/components/dashboard/today-glance-hub'
import {
  getCachedHouseholdSettings,
  getCachedHouseholdTimeContext,
} from '@/app/actions/household-actions'
import { getCachedTodayListGlance } from '@/app/actions/list-actions'
import { getCachedTodayScheduleGlance } from '@/app/actions/calendar-actions'
import {
  getCachedTonightMealGlance,
  getCachedWeekMealsData,
  getUpcomingSpecialMeals,
} from '@/app/actions/meal-actions'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  const [householdResult, timeContext, listGlance, mealGlance, specialMeals, scheduleGlance, weekMeals] =
    await Promise.all([
      getCachedHouseholdSettings(),
      getCachedHouseholdTimeContext(),
      getCachedTodayListGlance(),
      getCachedTonightMealGlance(),
      getUpcomingSpecialMeals(),
      getCachedTodayScheduleGlance(),
      getCachedWeekMealsData(),
    ])
  const household = householdResult.success ? householdResult.household : null
  const dinnersPlanned = (weekMeals.days ?? []).filter((d) => d.meal?.title?.trim()).length
  const partnerJoined = Boolean(
    household && (household.members.length > 1 || household.pendingInvitations.length > 0)
  )

  return (
    <TodayGlanceHub
      householdName={household?.name ?? null}
      householdTimezone={timeContext.timezone}
      needsTimezoneConfirm={timeContext.needsTimezoneConfirm}
      listGlance={listGlance}
      mealGlance={mealGlance}
      specialMeals={specialMeals}
      scheduleGlance={scheduleGlance}
      setupStatus={{
        calendarConnected: !scheduleGlance.needsConnect,
        partnerJoined,
        dinnersPlanned,
        canInvite: Boolean(household?.canInvite),
        canConnectCalendar: Boolean(scheduleGlance.canConnect),
      }}
    />
  )
}
