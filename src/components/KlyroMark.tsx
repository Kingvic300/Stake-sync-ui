/** Klyro's mark: the dark keyhole on yellow, in Klyro's own colors. */
export const KLYRO_YELLOW = '#FFD23F'
export const KLYRO_INK = '#141416'

export function KlyroMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} role="img" aria-label="Klyro">
      <rect width="32" height="32" rx="8" fill={KLYRO_YELLOW} />
      <g transform="translate(3.2 2.4) scale(0.8)">
        <circle cx="16" cy="12" r="10" fill={KLYRO_INK} />
        <path d="M11.6 19.5 9.7 27.6A1.9 1.9 0 0 0 11.55 30h8.9a1.9 1.9 0 0 0 1.85-2.4l-1.9-8.1Z" fill={KLYRO_INK} />
        <path d="M9.4 12C13 7.6 19 7.6 22.6 12 19 16.4 13 16.4 9.4 12Z" fill={KLYRO_YELLOW} />
        <circle cx="16" cy="12" r="2.3" fill="#111114" />
      </g>
    </svg>
  )
}
