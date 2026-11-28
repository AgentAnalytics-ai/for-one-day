'use client'

import Link from 'next/link'
import { signOut } from '@/app/auth/actions'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect, useMemo } from 'react'
import { BrandIcon } from '@/components/brand/brand-icon'
import { MarkBasket, MarkHome, MarkWeek } from '@/components/brand/brand-marks'
import { NavPillLogo } from '@/components/brand/nav-pill-logo'
import { HouseholdChrome } from '@/components/dashboard/household-chrome'
import { AppTabBar, type AppTabItem } from '@/components/ui/app-tab-bar'
import type { HouseholdSettings } from '@/app/actions/household-actions'
import { cn } from '@/lib/utils'

interface Profile {
  full_name: string | null
  avatar_url: string | null
  plan?: string
}

const HOME_ICON = <MarkHome className="h-7 w-7 sm:h-8 sm:w-8" />
const GROCERIES_ICON = <MarkBasket className="h-7 w-7 sm:h-8 sm:w-8" />
const WEEK_ICON = <MarkWeek className="h-7 w-7 sm:h-8 sm:w-8" />
/**
 * Home · Groceries · Week — named for the job, not the database.
 */
export function SimpleNav({
  profile,
  household,
}: {
  profile: Profile | null
  household: HouseholdSettings | null
}) {
  const pathname = usePathname() ?? ''
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isGearOpen, setIsGearOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const gearRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setIsDropdownOpen(false)
      }
      if (gearRef.current && !gearRef.current.contains(target)) {
        setIsGearOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const tabItems: AppTabItem[] = useMemo(
    () => [
      { name: 'Home', href: '/dashboard', icon: HOME_ICON, isActive: pathname === '/dashboard' },
      {
        name: 'Groceries',
        href: '/lists',
        icon: GROCERIES_ICON,
        isActive: pathname === '/lists' || pathname.startsWith('/lists/'),
      },
      { name: 'Week', href: '/week', icon: WEEK_ICON, isActive: pathname === '/week' || pathname.startsWith('/week/') },
    ],
    [pathname]
  )

  const GearButton = ({ className, onClick }: { className?: string; onClick?: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      aria-label="Family settings and sign out"
      aria-expanded={onClick ? isGearOpen : undefined}
      className={cn(
        'touch-tablet inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all duration-300 hover:bg-[#FAF7F2] active:scale-95',
        pathname.startsWith('/settings') && 'bg-[#FAF7F2] ring-1 ring-[#E7E2DA]',
        className
      )}
    >
      <BrandIcon name="gear" size="lg" />
    </button>
  )

  const GearMenu = () => (
    <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-[#E7E2DA] bg-white py-2 shadow-sm">
      <Link
        href="/settings#household"
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
        onClick={() => setIsGearOpen(false)}
      >
        <BrandIcon name="household" size="md" />
        Family settings
      </Link>
      <Link
        href="/settings#photos"
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
        onClick={() => setIsGearOpen(false)}
      >
        <BrandIcon name="photo" size="md" />
        Wall photos
      </Link>
      <Link
        href="/settings#account"
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
        onClick={() => setIsGearOpen(false)}
      >
        <BrandIcon name="key" size="md" />
        Account
      </Link>
      <div className="border-t border-[#F0EBE3] py-1">
        <form action={signOut}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
          >
            <BrandIcon name="lock" size="md" />
            Sign out now
          </button>
        </form>
      </div>
    </div>
  )

  const WallGear = ({ className }: { className?: string }) => (
    <div className={cn('relative', className)} ref={gearRef}>
      <GearButton onClick={() => setIsGearOpen(!isGearOpen)} />
      {isGearOpen ? <GearMenu /> : null}
    </div>
  )

  const DropdownMenu = () => (
    <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-[#E7E2DA] bg-white py-2 shadow-sm sm:w-64">
      <div className="border-b border-[#F0EBE3] px-4 py-3">
        <p className="text-sm font-medium text-primary-900">{profile?.full_name || 'User'}</p>
        <p className="truncate text-xs text-[#5C6478]">{household?.name ?? 'Your household'}</p>
      </div>
      <div className="py-1">
        <Link
          href="/settings#photos"
          className="flex items-center gap-3 px-4 py-2 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
          onClick={() => setIsDropdownOpen(false)}
        >
          <BrandIcon name="photo" size="md" />
          Wall photos
        </Link>
        <Link
          href="/settings#household"
          className="flex items-center gap-3 px-4 py-2 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
          onClick={() => setIsDropdownOpen(false)}
        >
          <BrandIcon name="household" size="md" />
          Family settings
        </Link>
        <Link
          href="/settings#profile"
          className="flex items-center gap-3 px-4 py-2 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50"
          onClick={() => setIsDropdownOpen(false)}
        >
          <BrandIcon name="calendar" size="md" />
          Profile · Calendar
        </Link>
      </div>
      <div className="border-t border-[#F0EBE3] py-1">
        <form action={signOut}>
          <button type="submit" className="flex w-full items-center gap-3 px-4 py-2 text-sm text-[#5C6478] hover:bg-[#F3EDE4]/50">
            <BrandIcon name="key" size="md" />
            Sign out
          </button>
        </form>
      </div>
    </div>
  )

  return (
    <>
      <div className="hidden h-3 lg:block" aria-hidden />

      {/* Phone / portrait: floating bottom tab bar */}
      <nav
        className="safe-area-x fixed bottom-0 left-0 right-0 z-50 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 lg:hidden"
        aria-label="Main navigation"
      >
        <div className="mx-auto flex max-w-lg items-center gap-2 sm:max-w-xl">
          <AppTabBar items={tabItems} variant="bottom" className="flex-1" />
          <WallGear />
        </div>
      </nav>

      {/* Desktop */}
      <nav className="sticky top-0 z-50 hidden bg-transparent lg:block">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="surface-card grid min-h-[5rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-4 py-2.5">
            <AppTabBar items={tabItems} variant="inline" />

            <div className="nav-pill-logo flex flex-col items-center justify-self-center gap-1">
              <Link href="/dashboard" className="group rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2">
                <NavPillLogo />
              </Link>
              <HouseholdChrome household={household} variant="inline" />
            </div>

            <div className="relative flex min-w-0 items-center justify-end gap-2" ref={dropdownRef}>
              {/* Settings stay one tap away — dropdown, not a dead-end page hunt */}
              <WallGear />
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="inline-flex max-w-full items-center gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-[#F3EDE4]/50 sm:px-3"
              >
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-8 w-8 shrink-0 overflow-hidden rounded-full">
                    <BrandIcon name="avatar" size="lg" />
                  </span>
                )}
                <span className="hidden max-w-[10rem] truncate text-sm font-medium text-primary-900 sm:inline">
                  {profile?.full_name || 'User'}
                </span>
              </button>
              {isDropdownOpen ? <DropdownMenu /> : null}
            </div>
          </div>
        </div>
      </nav>
    </>
  )
}
