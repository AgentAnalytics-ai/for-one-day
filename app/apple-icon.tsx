import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

const NAVY = '#102A43'
const AMBER = '#D97706'
const CREAM = '#FAF7F2'

/**
 * Apple touch icon — opaque cream field (iOS masks round corners).
 * Favicon stays transparent separately in icon.tsx / icon.svg.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          background: CREAM,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 52,
            width: 36,
            height: 36,
            borderRadius: 999,
            background: AMBER,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 104,
            width: 112,
            height: 8,
            borderRadius: 999,
            background: NAVY,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 122,
            width: 80,
            height: 6,
            borderRadius: 999,
            background: NAVY,
            opacity: 0.55,
          }}
        />
      </div>
    ),
    { ...size }
  )
}
