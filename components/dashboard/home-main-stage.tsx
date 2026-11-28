'use client'

import { useState } from 'react'
import Link from 'next/link'
import { TodayIntentHub } from '@/components/dashboard/today-intent-hub'
import { KitchenSetupCard, type KitchenSetupStatus } from '@/components/dashboard/kitchen-setup-card'
import type { TodayListGlance } from '@/app/actions/list-actions'
import type { DayMeals, MealSlot } from '@/lib/meal-slots'

type HomeMainStageProps = {
  planDate: string
  initialMeals: DayMeals | null
  defaultSlot: MealSlot
  canEditMeals: boolean
  listGlance: TodayListGlance | null
  setupStatus: KitchenSetupStatus | null
}

/**
 * Home stage — resting dashboard stays clean; journey only while at rest.
 */
export function HomeMainStage({
  planDate,
  initialMeals,
  defaultSlot,
  canEditMeals,
  listGlance,
  setupStatus,
}: HomeMainStageProps) {
  const [atRest, setAtRest] = useState(true)

  return (
    <div className="today-glance-main">
      <div className="today-glance-stage">
        {atRest && setupStatus ? <KitchenSetupCard status={setupStatus} /> : null}
        <TodayIntentHub
          planDate={planDate}
          initialMeals={initialMeals}
          defaultSlot={defaultSlot}
          canEditMeals={canEditMeals}
          listGlance={listGlance}
          onRestChange={setAtRest}
        />
      </div>

      {atRest ? (
        <Link
          href="/week#focus"
          className="today-glance-focus block text-center font-serif text-sm italic text-[#5C6478] transition-colors hover:text-primary-900 sm:text-base"
        >
          Be present at dinner — phones away.
        </Link>
      ) : null}
    </div>
  )
}
