'use client'

import Link from 'next/link'
import { signOut } from '@/app/auth/actions'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect, useMemo, type RefObject } from 'react'
import { BrandIcon, BrandMenuIcon } from '@/components/brand/brand-icon'
import { MarkBasket, MarkGear, MarkHome, MarkWeek } from '@/components/brand/brand-marks'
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

/** Same optical size in the brand pill — Home / Groceries / Week as one family. */
const TAB_MARK = 'h-7 w-7 sm:h-8 sm:w-8'
const HOME_ICON = <MarkHome className={TAB_MARK} />
const GROCERIES_ICON = <MarkBasket className={TAB_MARK} />
const WEEK_ICON = <MarkWeek className={TAB_MARK} />

const menuRow =
  'flex w-full items-center gap-3 px-4 py-2.5 text-sm leading-none text-[#5C6478] hover:bg-[#F3EDE4]/50'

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
  const gearMobileRef = useRef<HTMLDivElement>(null)
  const gearDesktopRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setIsDropdownOpen(false)
      }
      const inMobile = gearMobileRef.current?.contains(target)
      const inDesktop = gearDesktopRef.current?.contains(target)
      if (!inMobile && !inDesktop) setIsGearOpen(false)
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
        'touch-tablet inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300 hover:bg-[#FAF7F2] active:scale-95',
        pathname.startsWith('/settings') && 'bg-[#FAF7F2] ring-1 ring-[#E7E2DA]',
        className
      )}
    >
      <MarkGear className="h-5 w-5" />
    </button>
  )

  const GearMenu = ({ openUp }: { openUp?: boolean }) => (
    <div
      className={cn(
        'absolute right-0 z-[60] w-56 rounded-xl border border-[#E7E2DA] bg-white py-1.5 shadow-lg',
        openUp ? 'bottom-full mb-2' : 'top-full mt-2'
      )}
    >
      <Link href="/settings#household" className={menuRow} onClick={() => setIsGearOpen(false)}>
        <BrandMenuIcon name="household" />
        <span>Family settings</span>
      </Link>
      <Link href="/settings#photos" className={menuRow} onClick={() => setIsGearOpen(false)}>
        <BrandMenuIcon name="photo" />
        <span>Wall photos</span>
      </Link>
      <Link href="/settings#account" className={menuRow} onClick={() => setIsGearOpen(false)}>
        <BrandMenuIcon name="key" />
        <span>Account</span>
      </Link>
      <div className="mt-1 border-t border-[#F0EBE3] pt-1">
        <form action={signOut}>
          <button type="submit" className={menuRow}>
            <BrandMenuIcon name="lock" />
            <span>Sign out now</span>
          </button>
        </form>
      </div>
    </div>
  )

  const WallGear = ({
    className,
    openUp,
    gearRef,
  }: {
    className?: string
    openUp?: boolean
    gearRef: RefObject<HTMLDivElement | null>
  }) => (
    <div className={cn('relative flex items-center', className)} ref={gearRef}>
      <GearButton onClick={() => setIsGearOpen(!isGearOpen)} />
      {isGearOpen ? <GearMenu openUp={openUp} /> : null}
    </div>
  )

  const DropdownMenu = () => (
    <div className="absolute right-0 top-full z-[60] mt-2 w-56 rounded-xl border border-[#E7E2DA] bg-white py-1.5 shadow-lg sm:w-64">
      <div className="border-b border-[#F0EBE3] px-4 py-2.5">
        <p className="text-sm font-medium text-primary-900">{profile?.full_name || 'User'}</p>
        <p className="truncate text-xs text-[#5C6478]">{household?.name ?? 'Your household'}</p>
      </div>
      <div className="py-1">
        <Link href="/settings#photos" className={menuRow} onClick={() => setIsDropdownOpen(false)}>
          <BrandMenuIcon name="photo" />
          <span>Wall photos</span>
        </Link>
        <Link href="/settings#household" className={menuRow} onClick={() => setIsDropdownOpen(false)}>
          <BrandMenuIcon name="household" />
          <span>Family settings</span>
        </Link>
        <Link href="/settings#profile" className={menuRow} onClick={() => setIsDropdownOpen(false)}>
          <BrandMenuIcon name="calendar" />
          <span>Profile · Calendar</span>
        </Link>
      </div>
      <div className="border-t border-[#F0EBE3] pt-1">
        <form action={signOut}>
          <button type="submit" className={menuRow}>
            <BrandMenuIcon name="key" />
            <span>Sign out</span>
          </button>
        </form>
      </div>
    </div>
  )

  return (
    <>
      <div className="hidden h-3 lg:block" aria-hidden />

      <nav
        className="safe-area-x fixed bottom-0 left-0 right-0 z-50 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 lg:hidden"
        aria-label="Main navigation"
      >
        <div className="mx-auto flex max-w-lg items-center gap-2 sm:max-w-xl">
          <AppTabBar items={tabItems} variant="bottom" className="flex-1" />
          <WallGear openUp gearRef={gearMobileRef} />
        </div>
      </nav>

      <nav className="sticky top-0 z-50 hidden overflow-visible bg-transparent lg:block">
        <div className="mx-auto max-w-7xl overflow-visible px-4 sm:px-6 lg:px-8">
          <div className="surface-card grid min-h-[5.5rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 overflow-visible px-4 py-3">
            <AppTabBar items={tabItems} variant="inline" />

            <div className="nav-pill-logo flex flex-col items-center justify-self-center gap-1.5">
              <Link
                href="/dashboard"
                className="group rounded-xl py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2"
              >
                <NavPillLogo size="wall" />
              </Link>
              <HouseholdChrome household={household} variant="inline" />
            </div>

            <div
              className="relative flex min-w-0 items-center justify-end gap-1.5 overflow-visible"
              ref={dropdownRef}
            >
              <WallGear gearRef={gearDesktopRef} />
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="inline-flex h-11 max-w-full items-center gap-2 rounded-xl px-2 transition-colors hover:bg-[#FAF7F2] sm:px-2.5"
              >
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FAF7F2]">
                    <BrandIcon name="avatar" size="md" />
                  </span>
                )}
                <span className="hidden max-w-[10rem] truncate text-sm font-medium leading-none text-primary-900 sm:inline">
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
