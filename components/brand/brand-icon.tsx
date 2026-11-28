import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * Recraft noun icons — sit flush in the UI (no badge circles).
 * Sized for tablet readability.
 */
export const BRAND_ICONS = {
  home: '/brand/icons/home.png',
  basket: '/brand/icons/basket.png',
  week: '/brand/icons/week.png',
  'week-bars': '/brand/icons/week-bars.png',
  plate: '/brand/icons/plate.png',
  'plate-cutlery': '/brand/icons/plate-cutlery.png',
  gear: '/brand/icons/gear.png',
  mic: '/brand/icons/mic.png',
  spark: '/brand/icons/spark.png',
  fridge: '/brand/icons/fridge.png',
  bell: '/brand/icons/bell.png',
  lock: '/brand/icons/lock.png',
  check: '/brand/icons/check.png',
  flame: '/brand/icons/flame.png',
  calendar: '/brand/icons/calendar.png',
  key: '/brand/icons/key.png',
  photo: '/brand/icons/photo.png',
  household: '/brand/icons/household.png',
  pass: '/brand/icons/pass.png',
  dismiss: '/brand/icons/dismiss.png',
  list: '/brand/icons/list.png',
  avatar: '/brand/icons/avatar.png',
  'app-icon': '/brand/icons/app-icon.png',
} as const

export type BrandIconName = keyof typeof BRAND_ICONS

const SIZE_PX = {
  xs: 28,
  sm: 32,
  md: 40,
  lg: 48,
  xl: 56,
} as const

type BrandIconProps = {
  name: BrandIconName
  size?: keyof typeof SIZE_PX
  className?: string
  alt?: string
}

export function BrandIcon({ name, size = 'md', className, alt = '' }: BrandIconProps) {
  const px = SIZE_PX[size]
  return (
    <Image
      src={BRAND_ICONS[name]}
      alt={alt}
      width={px}
      height={px}
      className={cn('brand-icon object-contain', className)}
      draggable={false}
    />
  )
}
