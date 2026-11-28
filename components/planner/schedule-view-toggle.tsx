'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ScheduleViewMode } from '@/lib/calendar-view-utils'

type ScheduleViewToggleProps = {
  view: ScheduleViewMode
  className?: string
}

export function ScheduleViewToggle({ view, className }: ScheduleViewToggleProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const setView = (next: ScheduleViewMode) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next === 'week') {
      params.delete('view')
    } else {
      params.set('view', next)
    }
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  return (
    <div
      className={cn(
        'inline-flex items-stretch gap-0.5 rounded-2xl border border-[#E7E2DA] bg-[#FAF7F2]/90 p-1 shadow-[0_4px_24px_rgba(16,42,67,0.06)]',
        className
      )}
      role="tablist"
      aria-label="Calendar view"
    >
      {(
        [
          { id: 'week' as const, label: 'Week', icon: LayoutGrid },
          { id: 'month' as const, label: 'Month', icon: CalendarDays },
        ] as const
      ).map(({ id, label, icon: Icon }) => {
        const active = view === id
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setView(id)}
            className={cn(
              'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold tracking-tight transition-all duration-300',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2',
              active
                ? 'bg-primary-900 text-white shadow-sm'
                : 'text-[#5C6478] hover:bg-white/80 hover:text-primary-900'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </button>
        )
      })}
    </div>
  )
}
