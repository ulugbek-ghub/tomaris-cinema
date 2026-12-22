import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'

import { useReducedMotion } from '@/hooks/use-reduced-motion'
import { TIER_LABELS } from '@/domain/format'
import type { Seat as SeatModel } from '@/domain/types'

/**
 * One seat.
 *
 * Three states, distinguished by fill *and* shape as well as colour, so the
 * map stays readable without relying on hue:
 *
 *  - free      — hollow frosted seat
 *  - selected  — filled with the projector beam, plus a glow ring
 *  - taken     — dimmed, flattened, and inert
 *
 * Feedback on tap is deliberately immediate: the press scales down on
 * `:active` before the state flips, and the selection pops back past 1.0 so the
 * seat feels like it was pushed and released. Only `transform` and `opacity`
 * are animated, and the glow is a static box-shadow on a pseudo-element whose
 * opacity GSAP drives — repainting a blurred shadow every frame would cost
 * far more than it is worth.
 */
export function SeatButton({
  seat,
  state,
  onToggle,
}: {
  seat: SeatModel
  state: 'free' | 'selected' | 'taken'
  onToggle: (seat: SeatModel) => void
}) {
  const wrapperRef = useRef<HTMLButtonElement>(null)
  const reducedMotion = useReducedMotion()

  // Runs only on the transition into `selected`, so a 80-seat hall animates two
  // seats per tap rather than eighty.
  useLayoutEffect(() => {
    if (state !== 'selected' || reducedMotion) return
    const element = wrapperRef.current
    if (element === null) return

    gsap.fromTo(
      element,
      { scale: 0.68 },
      { scale: 1, duration: 0.45, ease: 'back.out(2.8)', overwrite: 'auto' },
    )
  }, [state, reducedMotion])

  const isSelected = state === 'selected'
  const isTaken = state === 'taken'

  return (
    <button
      ref={wrapperRef}
      type="button"
      role="checkbox"
      aria-checked={isSelected}
      disabled={isTaken}
      aria-label={`${seat.row}-qator, ${seat.number}-oʻrin, ${TIER_LABELS[seat.tier]}${
        isTaken ? ', band qilingan' : isSelected ? ', tanlangan' : ', boʻsh'
      }`}
      onClick={() => onToggle(seat)}
      data-seat={seat.id}
      data-state={state}
      data-tier={seat.tier}
      className="relative grid aspect-square w-full place-items-center rounded-[30%] transition-[filter,opacity] duration-150 ease-[var(--ease-out-expo)] active:scale-[0.9] disabled:active:scale-100"
    >
      {/* Glow layer — painted once, opacity-animated. */}
      <span
        aria-hidden="true"
        className={`absolute -inset-1 rounded-[38%] blur-[6px] transition-opacity duration-200 ${
          isSelected ? 'bg-beam-500/55 opacity-100' : 'opacity-0'
        }`}
      />

      <span
        className={`relative grid size-full place-items-center rounded-[30%] border transition-[background-color,border-color,opacity] duration-200 ease-[var(--ease-out-expo)] ${
          isSelected
            ? 'border-beam-200/70 bg-beam-500/85 shadow-[inset_0_1px_0_oklch(100%_0_0/0.5)]'
            : isTaken
              ? 'border-white/[0.05] bg-white/[0.03] opacity-45'
              : 'border-white/14 bg-white/[0.07] hover:border-beam-500/50 hover:bg-beam-500/15'
        }`}
      >
        {/* The seat glyph. The wrapper is what GSAP scales, per the
            animate-the-wrapper rule — scaling the SVG itself would distort
            the stroke. */}
        <svg
          viewBox="0 0 28 24"
          aria-hidden="true"
          className={`w-[62%] transition-opacity duration-200 ${
            isTaken ? 'opacity-40' : isSelected ? 'opacity-95' : 'opacity-70'
          }`}
        >
          <rect
            x="3"
            y="7"
            width="22"
            height="14"
            rx="4.5"
            fill={isSelected ? 'var(--color-abyss)' : 'currentColor'}
            fillOpacity={isSelected ? 0.55 : 0.35}
          />
          <rect
            x="5.5"
            y="2.5"
            width="17"
            height="7"
            rx="3.5"
            fill={isSelected ? 'var(--color-abyss)' : 'currentColor'}
            fillOpacity={isSelected ? 0.55 : 0.35}
          />
        </svg>
      </span>

      {isSelected ? <span className="sr-only">tanlangan</span> : null}
    </button>
  )
}