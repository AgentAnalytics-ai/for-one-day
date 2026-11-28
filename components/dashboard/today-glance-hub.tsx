import { TodayHeroClock } from '@/components/dashboard/today-hero-clock'
import { HouseholdTimezonePrompt } from '@/components/dashboard/household-timezone-prompt'
import { WallPhotoFrame } from '@/components/dashboard/wall-photo-frame'
import { MemoryPhoneLink } from '@/components/dashboard/memory-phone-link'
import { HomeMainStage } from '@/components/dashboard/home-main-stage'
import { TodayDayAgenda } from '@/components/dashboard/today-day-agenda'
import type { KitchenSetupStatus } from '@/components/dashboard/kitchen-setup-card'
import { TodayPlannedCard } from '@/components/dashboard/today-planned-card'
import type { TodayScheduleGlance } from '@/app/actions/calendar-actions'
import type { TodayListGlance } from '@/app/actions/list-actions'
import type { TonightMealGlance, UpcomingSpecialMeals } from '@/app/actions/meal-actions'

type TodayGlanceHubProps = {
  householdName: string | null
  householdTimezone: string
  needsTimezoneConfirm: boolean
  listGlance: TodayListGlance | null
  mealGlance: TonightMealGlance | null
  specialMeals: UpcomingSpecialMeals | null
  scheduleGlance: TodayScheduleGlance | null
  setupStatus: KitchenSetupStatus | null
}

/**
 * Home — clock, one ask, what’s next to cook or buy; photo and today’s calendar beside.
 */
export function TodayGlanceHub({
  householdName,
  householdTimezone,
  needsTimezoneConfirm,
  listGlance,
  mealGlance,
  specialMeals,
  scheduleGlance,
  setupStatus,
}: TodayGlanceHubProps) {
  return (
    <div className="today-glance-shell">
      <div className="today-glance-frame">
        {needsTimezoneConfirm ? (
          <div className="today-glance-tz">
            <HouseholdTimezonePrompt show={needsTimezoneConfirm} compact />
          </div>
        ) : null}

        <header className="today-glance-hero text-center">
          {householdName ? (
            <p className="today-glance-eyebrow text-[11px] font-medium text-[#5C6478] sm:text-xs">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C6478]/70">
                Kitchen
              </span>
              {' · '}
              <span>{householdName}</span>
            </p>
          ) : null}
          <TodayHeroClock timeZone={householdTimezone} />
        </header>

        <div className="today-glance-body">
          <HomeMainStage
            planDate={mealGlance?.planDate ?? ''}
            initialMeals={mealGlance?.meals ?? null}
            defaultSlot={mealGlance?.defaultSlot ?? 'dinner'}
            canEditMeals={Boolean(mealGlance?.canEdit)}
            listGlance={listGlance}
            setupStatus={setupStatus}
          />

          <div className="today-glance-side">
            <WallPhotoFrame />
            <TodayDayAgenda glance={scheduleGlance} />
            <TodayPlannedCard
              planDate={mealGlance?.planDate ?? ''}
              meals={mealGlance?.meals ?? null}
              specialSlots={mealGlance?.specialSlots ?? []}
              upcoming={specialMeals?.meals ?? []}
              canEdit={Boolean(mealGlance?.canEdit)}
            />
          </div>
        </div>
      </div>

      <MemoryPhoneLink />
    </div>
  )
}
