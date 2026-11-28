import Link from 'next/link'
import { TodayHeroClock } from '@/components/dashboard/today-hero-clock'
import { HouseholdTimezonePrompt } from '@/components/dashboard/household-timezone-prompt'
import { WallPhotoFrame } from '@/components/dashboard/wall-photo-frame'
import { MemoryPhoneLink } from '@/components/dashboard/memory-phone-link'
import { TodayIntentHub } from '@/components/dashboard/today-intent-hub'
import { TodayDayAgenda } from '@/components/dashboard/today-day-agenda'
import { KitchenSetupCard, type KitchenSetupStatus } from '@/components/dashboard/kitchen-setup-card'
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
 * Today hub — clock, one ask line with four starting points; photo and today's calendar on the side.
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
                At home
              </span>
              {' · '}
              <span>{householdName}</span>
            </p>
          ) : null}
          <TodayHeroClock timeZone={householdTimezone} />
        </header>

        <div className="today-glance-body">
          <div className="today-glance-main">
            {setupStatus ? <KitchenSetupCard status={setupStatus} /> : null}
            <TodayIntentHub
              planDate={mealGlance?.planDate ?? ''}
              initialMeals={mealGlance?.meals ?? null}
              defaultSlot={mealGlance?.defaultSlot ?? 'dinner'}
              canEditMeals={Boolean(mealGlance?.canEdit)}
              listGlance={listGlance}
            />

            <Link
              href="/week#focus"
              className="today-glance-focus block text-center font-serif text-sm italic text-[#5C6478] transition-colors hover:text-primary-900 sm:text-base"
            >
              Be present at dinner — phones away.
            </Link>
          </div>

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
