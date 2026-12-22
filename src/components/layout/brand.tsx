/**
 * The house mark: a projector aperture over the wordmark. The mark is the
 * same shape as the screen arc in the seat map — the brand and the product
 * are the same object.
 */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="relative grid size-9 shrink-0 place-items-center">
        <svg viewBox="0 0 36 36" className="size-9" aria-hidden="true">
          <defs>
            <linearGradient id="tomaris-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-beam-100)" />
              <stop offset="100%" stopColor="var(--color-beam-600)" />
            </linearGradient>
          </defs>
          {/* Projected screen arc. */}
          <path
            d="M4 11 Q18 17 32 11 L32 15 Q18 21 4 15 Z"
            fill="url(#tomaris-beam)"
            opacity="0.95"
          />
          {/* Light cone falling from the lens. */}
          <path d="M18 21 L27 32 L9 32 Z" fill="url(#tomaris-beam)" opacity="0.28" />
          <circle cx="18" cy="24" r="2.1" fill="var(--color-beam-300)" />
        </svg>
      </span>

      <span className="flex flex-col leading-none">
        <span className="font-display text-[15px] font-bold tracking-tight text-ink">
          Toʻmaris
        </span>
        {compact ? null : (
          <span className="mt-0.5 text-[10px] font-semibold tracking-[0.28em] text-ink-faint uppercase">
            Cinema
          </span>
        )}
      </span>
    </span>
  )
}