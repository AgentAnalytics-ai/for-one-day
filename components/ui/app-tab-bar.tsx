'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'

export type AppTabItem = {
  name: string
  href: string
  icon: React.ReactNode
  isActive: boolean
}

type AppTabBarProps = {
  items: AppTabItem[]
  variant: 'bottom' | 'inline'
  className?: string
}

/**
 * Tab bar — soft active (cream), so brand icons stay part of the page.
 */
export function AppTabBar({ items, variant, className }: AppTabBarProps) {
  const isBottom = variant === 'bottom'

  return (
    <div
      className={cn(
        'flex items-stretch gap-0.5 rounded-2xl border border-[#E7E2DA] bg-white/70 p-1 shadow-[0_4px_24px_rgba(16,42,67,0.06)] backdrop-blur-md',
        isBottom ? 'w-full' : 'inline-flex',
        className
      )}
      role="tablist"
    >
      {items.map((item) => (
        <Link
          key={item.name}
          href={item.href}
          role="tab"
          aria-selected={item.isActive}
          aria-current={item.isActive ? 'page' : undefined}
          className={cn(
            'relative flex flex-1 flex-col items-center justify-center rounded-xl transition-all duration-300 ease-out',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2',
            isBottom ? 'min-h-[60px] gap-0.5 px-1 py-1.5' : 'min-h-[52px] gap-2 px-4 py-2 sm:flex-row',
            item.isActive
              ? 'bg-[#FAF7F2] text-primary-900 shadow-sm ring-1 ring-[#E7E2DA]'
              : 'text-[#5C6478] hover:bg-[#FAF7F2]/70 hover:text-primary-900 active:scale-[0.98]'
          )}
        >
          <span className={cn('flex items-center justify-center', item.isActive && 'opacity-100')}>
            {item.icon}
          </span>
          <span
            className={cn(
              'font-semibold tracking-tight',
              isBottom ? 'max-w-[4.5rem] truncate text-[11px] leading-tight' : 'text-sm',
              item.isActive ? 'text-primary-900' : 'text-[#5C6478]'
            )}
          >
            {item.name}
          </span>
        </Link>
      ))}
    </div>
  )
}
