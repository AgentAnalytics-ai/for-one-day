'use client'

import { useEffect, useState } from 'react'
import { SunMotif } from '@/components/brand/sun-motif'
import { useWallMode } from '@/lib/use-wall-mode'
import { useWallSlideshow } from '@/lib/use-wall-slideshow'
import { WallSlideshowCanvas } from '@/components/dashboard/wall-slideshow-canvas'
import { hourInTimezone, isEveningHour } from '@/lib/household-timezone'
import type { WallSlideshowImage } from '@/lib/wall-slideshow'

type WallPhotoFullscreenProps = {
  open: boolean
  onClose: () => void
  images: WallSlideshowImage[]
  timezone: string
  mode?: 'focus' | 'idle'
}

function formatWallDate(timeZone: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date())
  }
}

function formatWallTime(timeZone: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date())
  }
}

/** Gallery — photo on mat, sun mark only (no chrome bar). */
export function WallPhotoFullscreen({
  open,
  onClose,
  images,
  timezone,
  mode = 'focus',
}: WallPhotoFullscreenProps) {
  const [wallDate, setWallDate] = useState(() => formatWallDate(timezone))
  const [wallTime, setWallTime] = useState(() => formatWallTime(timezone))
  const [isEvening, setIsEvening] = useState(() =>
    isEveningHour(hourInTimezone(new Date(), timezone))
  )

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const tick = () => {
      const now = new Date()
      setWallDate(formatWallDate(timezone))
      setWallTime(formatWallTime(timezone))
      setIsEvening(isEveningHour(hourInTimezone(now, timezone)))
    }
    tick()
    const t = setInterval(tick, 30_000)
    return () => clearInterval(t)
  }, [open, timezone])

  if (!open || images.length === 0) return null

  return (
    <div
      className="wall-photo-fullscreen fixed inset-0 z-[200] bg-[#F3EDE4]"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'idle' ? 'Kitchen tablet gallery' : 'Full screen photos'}
    >
      <div className="wall-photo-fullscreen__stage relative h-full w-full">
        <div className="wall-photo-fullscreen__hud">
          <button
            type="button"
            onClick={onClose}
            className="wall-photo-fullscreen__home touch-tablet"
            aria-label={mode === 'idle' ? 'Wake tablet' : 'Back to Today'}
          >
            <SunMotif animated tone={isEvening ? 'evening' : 'day'} className="h-6 w-auto sm:h-7" />
          </button>
          <div className="wall-photo-fullscreen__meta" aria-live="polite">
            <p className="wall-photo-fullscreen__time">{wallTime}</p>
            <p className="wall-photo-fullscreen__date">{wallDate}</p>
          </div>
        </div>

        <WallSlideshowCanvas images={images} variant="fullscreen" fit="contain" className="h-full w-full" />

        {mode === 'idle' ? (
          <button
            type="button"
            onClick={onClose}
            className="wall-photo-fullscreen__wake touch-tablet absolute inset-x-0 bottom-0 z-10"
            aria-label="Tap to wake"
          >
            Tap to wake
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** Side portrait frame on the kitchen wall — tap for gallery. No counts, no labels. */
export function WallPhotoFrame() {
  const isWall = useWallMode()
  const { images, hasPhotos, loaded, timezone } = useWallSlideshow()
  const [focused, setFocused] = useState(false)

  if (!isWall || !loaded || !hasPhotos) return null

  return (
    <>
      <aside className="today-glance-gallery">
        <button
          type="button"
          onClick={() => setFocused(true)}
          className="today-wall-photo-frame group w-full text-left"
          aria-label="Open photos"
        >
          <div className="today-wall-photo-frame__mat">
            <div className="today-wall-photo-frame__window">
              <WallSlideshowCanvas images={images} variant="frame" fit="contain" />
            </div>
          </div>
        </button>
      </aside>

      <WallPhotoFullscreen
        open={focused}
        onClose={() => setFocused(false)}
        images={images}
        timezone={timezone}
        mode="focus"
      />
    </>
  )
}
