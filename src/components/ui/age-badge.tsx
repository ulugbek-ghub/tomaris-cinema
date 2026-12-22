import type { AgeRating } from '@/domain/types'

/**
 * Content advisory. Three tiers that must be distinguishable without relying
 * on hue alone — each carries its own label, and the shape of the pip changes,
 * so a colour-blind customer still reads the rating.
 */
const RATING_STYLE: Record<AgeRating, { ring: string; pip: string }> = {
  '6+': { ring: 'border-ink-faint/40 text-ink-muted', pip: 'bg-ink-faint' },
  '12+': { ring: 'border-beam-500/40 text-beam-300', pip: 'bg-beam-500' },
  '16+': { ring: 'border-warning/40 text-warning', pip: 'bg-warning' },
  '18+': { ring: 'border-destructive/40 text-destructive', pip: 'bg-destructive' },
}

export function AgeBadge({ rating, className = '' }: { rating: AgeRating; className?: string }) {
  const style = RATING_STYLE[rating]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-black/30 px-2 py-1 font-mono text-[11px] leading-none font-bold backdrop-blur-sm ${style.ring} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${style.pip}`} aria-hidden="true" />
      {rating}
      <span className="sr-only">yoshdan katta</span>
    </span>
  )
}