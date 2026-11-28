import type { WeekMealsData } from '@/app/actions/meal-actions'
import { cn } from '@/lib/utils'

type WeekDinnerProgressProps = {
  weekData: WeekMealsData
  upcomingDays: WeekMealsData['days']
}

function hasAnyMeal(meal: WeekMealsData['days'][number]['meal']): boolean {
  return Boolean(
    meal?.title?.trim() || meal?.breakfastTitle?.trim() || meal?.lunchTitle?.trim() || meal?.snackTitle?.trim()
  )
}

/** How many of the days on screen have at least one meal planned. */
export function WeekDinnerProgress({ weekData, upcomingDays }: WeekDinnerProgressProps) {
  if (!weekData.success || upcomingDays.length === 0) return null

  const total = upcomingDays.length
  const planned = upcomingDays.filter((d) => hasAnyMeal(d.meal)).length
  const fillPercent = Math.min(100, (planned / total) * 100)
  const complete = planned >= total

  const label = complete ? `Next ${total} days are planned` : `${planned} of ${total} days planned`
  const ariaLabel = `${planned} of ${total} upcoming days have meals planned`

  return (
    <div
      className={cn(
        'week-dinner-progress flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3.5 py-2.5 sm:gap-x-4 sm:px-4',
        complete
          ? 'border-amber-200/80 bg-amber-50/50'
          : 'border-[#E7E2DA]/90 bg-[#FAF7F2]/40'
      )}
      aria-label={ariaLabel}
    >
      <p className="text-sm font-medium text-primary-900">{label}</p>

      <div className="h-1.5 min-w-[5rem] flex-1 overflow-hidden rounded-full bg-[#E7E2DA]/80 sm:max-w-[10rem]">
        <div
          className={cn(
            'readiness-bar-fill h-full rounded-full transition-all duration-700 ease-out',
            complete ? 'bg-amber-500' : 'bg-primary-800'
          )}
          style={{ width: `${fillPercent}%` }}
        />
      </div>

      {!complete && total > 0 ? (
        <span className="text-[11px] font-semibold tabular-nums text-[#5C6478]">
          {Math.round(fillPercent)}%
        </span>
      ) : null}
    </div>
  )
}
