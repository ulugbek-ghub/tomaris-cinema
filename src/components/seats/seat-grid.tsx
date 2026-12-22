import { Fragment, useEffect, useRef } from 'react'

import type { Seat as SeatModel, SeatId } from '@/domain/types'
import type { SeatRow } from '@/domain/seat-map'
import { SeatButton } from './seat'

/**
 * The hall.
 *
 * All rows share ONE horizontal scroll container, so swiping moves the whole
 * room together instead of one row at a time. Row letters sit in a pinned
 * column outside the scroller so they stay visible while the seats slide.
 * On mount the scroller is centred, so a phone opens on the middle block
 * (the best seats) rather than on the left aisle.
 */
export function SeatGrid({
  rows,
  occupied,
  selected,
  onToggle,
}: {
  rows: readonly SeatRow[]
  occupied: ReadonlySet<SeatId>
  selected: ReadonlySet<SeatId>
  onToggle: (seat: SeatModel) => void
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = scrollerRef.current
    if (element === null) return
    element.scrollLeft = Math.max(0, (element.scrollWidth - element.clientWidth) / 2)
  }, [])

  return (
    <div data-seat-map className="flex items-start gap-2 sm:gap-3">
      {/* Row letters, pinned. */}
      <div aria-hidden="true" className="flex shrink-0 flex-col gap-1.5 sm:gap-2">
        {rows.map((row) => (
          <div
            key={row.letter}
            className="flex h-10 w-5 items-center justify-center font-mono text-[11px] leading-none font-bold text-ink-faint sm:h-8 sm:w-7"
          >
            {row.letter}
          </div>
        ))}
      </div>

      {/* Every row inside one scroller. */}
      <div
        ref={scrollerRef}
        className="scroll-slim -mr-4 min-w-0 flex-1 overflow-x-auto pr-4 pb-1 sm:mr-0 sm:pr-0"
      >
        <div className="flex w-max flex-col gap-1.5 sm:gap-2">
          {rows.map((row) => (
            <div key={row.letter} data-seat-row={row.letter} className="flex items-center gap-1 sm:gap-1.5">
              {row.seats.map((seat) => {
                const state = selected.has(seat.id) ? 'selected' : occupied.has(seat.id) ? 'taken' : 'free'
                return (
                  <Fragment key={seat.id}>
                    <div className="h-10 w-10 shrink-0 sm:h-8 sm:w-8">
                      <SeatButton seat={seat} state={state} onToggle={onToggle} />
                    </div>
                    {row.aisleAfter.includes(seat.number) ? (
                      <div aria-hidden="true" className="w-3 shrink-0 sm:w-5" />
                    ) : null}
                  </Fragment>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
