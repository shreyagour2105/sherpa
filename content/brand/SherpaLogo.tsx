import { useId } from 'react'

/**
 * Sherpa logo — app-ready (midnight blue + gold mountain "S").
 * Usage:
 *   <SherpaLogo height={32} />                       // full logo, light backgrounds (navbar)
 *   <SherpaLogo height={32} tone="dark" />           // full logo, dark backgrounds
 *   <SherpaLogo variant="mark" height={28} />        // icon only (collapsed sidebar, mobile)
 * Wordmark font: Fraunces 800 (falls back to Georgia). Load it once in index.html:
 *   <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,800&display=swap" rel="stylesheet">
 */
export function SherpaLogo({
  variant = 'full',
  tone = 'light',
  height = 32,
  title = 'Sherpa',
}: {
  variant?: 'full' | 'mark'
  tone?: 'light' | 'dark'
  height?: number
  title?: string
}) {
  const p = useId().replace(/:/g, '')
  const width = variant === 'full' ? (height * 232) / 64 : height
  return (
    <svg
      width={width}
      height={height}
      viewBox={variant === 'full' ? '0 0 232 64' : '0 0 64 64'}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={`${p}lit`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F7BD0" />
          <stop offset="1" stopColor="#1B3570" />
        </linearGradient>
        <linearGradient id={`${p}dark`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#16295A" />
          <stop offset="1" stopColor="#081128" />
        </linearGradient>
        <linearGradient id={`${p}gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE9A3" />
          <stop offset="0.5" stopColor="#E9BC45" />
          <stop offset="1" stopColor="#B07A1C" />
        </linearGradient>
      </defs>
      <path d="M32 6 L4 55 L36 55 Z" fill={`url(#${p}lit)`} stroke={`url(#${p}lit)`} strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 6 L36 55 L60 55 Z" fill={`url(#${p}dark)`} stroke={`url(#${p}dark)`} strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 6 L38.5 17.5 L35 16.2 L32 20 L28.6 16.4 L25.6 18 Z" fill="#FFFFFF" />
      <path d="M42 27 C36 22 24 24 25 32 C26 39 42 38 42 46 C42 54 30 56 23 51" fill="none" stroke="#5C3E08" strokeWidth="6.5" strokeLinecap="round" transform="translate(0.6 1.8)" />
      <path d="M42 27 C36 22 24 24 25 32 C26 39 42 38 42 46 C42 54 30 56 23 51" fill="none" stroke={`url(#${p}gold)`} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M43.5 26 V9.5" stroke="#E9BC45" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M44.5 9.5 L53.5 12.5 L44.5 15.8 Z" fill="#F2C94C" />
      <rect x="2" y="55" width="60" height="5" rx="2.5" fill={tone === 'dark' ? '#22407F' : '#0B1630'} />
      {variant === 'full' && (
        <text
          x="74"
          y="47"
          fontFamily="Fraunces, Georgia, 'Times New Roman', serif"
          fontWeight={800}
          fontSize={40}
          letterSpacing={-0.5}
          fill={tone === 'dark' ? '#F6F2E8' : '#0B1630'}
        >
          Sherpa
        </text>
      )}
    </svg>
  )
}
