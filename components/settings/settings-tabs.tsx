'use client'

import { BrandIcon, type BrandIconName } from '@/components/brand/brand-icon'
import { cn } from '@/lib/utils'

export type SettingsTabId = 'household' | 'photos' | 'profile' | 'billing' | 'account'

const TABS: { id: SettingsTabId; label: string; icon: BrandIconName }[] = [
  { id: 'household', label: 'Household', icon: 'household' },
  { id: 'photos', label: 'Photos', icon: 'photo' },
  { id: 'profile', label: 'Profile', icon: 'calendar' },
  { id: 'billing', label: 'Plan', icon: 'check' },
  { id: 'account', label: 'Account', icon: 'key' },
]

export function SettingsTabs({
  active,
  onChange,
}: {
  active: SettingsTabId
  onChange: (id: SettingsTabId) => void
}) {
  return (
    <nav
      className="mb-6 flex gap-0.5 overflow-x-auto rounded-2xl border border-[#E7E2DA] bg-white/70 p-1 scrollbar-hide"
      aria-label="Family settings"
      role="tablist"
    >
      {TABS.map((tab) => {
        const isActive = active === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              'flex min-w-[4.75rem] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-sm font-semibold transition-all duration-300 ease-out sm:flex-row sm:gap-2.5 sm:px-3',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2',
              isActive
                ? 'bg-[#FAF7F2] text-primary-900 shadow-sm ring-1 ring-[#E7E2DA]'
                : 'text-[#5C6478] hover:bg-[#FAF7F2]/70 hover:text-primary-900'
            )}
          >
            <BrandIcon name={tab.icon} size="md" />
            <span>{tab.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export function settingsTabFromHash(hash: string): SettingsTabId {
  const id = hash.replace('#', '')
  if (TABS.some((t) => t.id === id)) return id as SettingsTabId
  return 'household'
}
