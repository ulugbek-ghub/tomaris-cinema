/**
 * The screen.
 *
 * A curved band with a hot filament along its top edge and light spilling onto
 * the floor in front of it. This is the app's signature shape: the same arc is
 * drawn into the brand mark, so the product and the identity are one object.
 *
 * The SVG stretches horizontally (`preserveAspectRatio="none"`), which is safe
 * here because the artwork is a pure gradient — no type or geometry that could
 * visibly distort.
 */
export function ScreenArc() {
  return (
    <div className="relative mx-auto w-full max-w-3xl select-none" aria-hidden="true">
      <svg viewBox="0 0 400 56" preserveAspectRatio="none" className="block h-[clamp(2rem,7vw,3.5rem)] w-full">
        <defs>
          <linearGradient id="tomaris-screen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-beam-100)" stopOpacity="0.85" />
            <stop offset="35%" stopColor="var(--color-beam-500)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-beam-700)" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="tomaris-filament" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--color-beam-500)" stopOpacity="0.1" />
            <stop offset="22%" stopColor="var(--color-beam-100)" stopOpacity="1" />
            <stop offset="78%" stopColor="var(--color-beam-100)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--color-beam-500)" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* The screen surface, bowed toward the audience. */}
        <path d="M0 6 Q200 40 400 6 L400 20 Q200 54 0 20 Z" fill="url(#tomaris-screen)" />
        {/* The filament — the hot top edge. */}
        <path d="M0 6 Q200 40 400 6" fill="none" stroke="url(#tomaris-filament)" strokeWidth="2.5" />
      </svg>

      {/* Light spilling off the screen onto the floor. */}
      <div className="pointer-events-none absolute inset-x-6 top-full h-16 -translate-y-4 bg-[radial-gradient(50%_100%_at_50%_0%,oklch(0.86_0.13_82/0.22),transparent_70%)] blur-xl" />

      <p className="mt-3 text-center text-[10px] font-semibold tracking-[0.3em] text-ink-faint uppercase">
        Ekran tomon
      </p>
    </div>
  )
}