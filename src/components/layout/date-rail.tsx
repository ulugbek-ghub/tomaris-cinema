import { useEffect, useRef } from 'react'

import { dayStatus, localDayOf } from '@/lib/dates'
import { dayOfMonth, monthShort, weekdayShort } from '@/domain/format'
import { useProgrammeStore } from '@/stores/programme-store'
import { useBookingStore } from '@/stores/booking-store'
import type { IsoDate } from '@/domain/types'

/**
 * The rolling week as a horizontal strip of pills, always visible on the
 * schedule — on phones it sits in the sticky header so switching day never
 * requires opening a menu.
 */
export function DateRail({ onSelect }: { onSelect?: (date: IsoDate) => void }) {
  const data = useProgrammeStore((state) => state.data)
  const selectedDate = useBookingStore((state) => state.selectedDate)
  const selectDate = useBookingStore((state) => state.selectDate)
  const stripRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [selectedDate])

  if (data === null) return null
  const today = localDayOf(data.now)
  const daysWithSessions = new Set(data.sessions.filter((s) => s.bookable !== false).map((s) => s.date))

  return (
    <div
      ref={stripRef}
      role="radiogroup"
      aria-label="Seans sanasi"
      className="scroll-slim flex gap-1.5 overflow-x-auto px-4 py-1.5 sm:px-6 lg:px-8"
    >
      {data.days.map((iso) => {
        const status = dayStatus(iso, today)
        const isSelected = iso === selectedDate
        const isToday = status === 'today'
        const hasSessions = daysWithSessions.has(iso)

        return (
          <button
            key={iso}
            ref={isSelected ? activeRef : undefined}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={`${dayOfMonth(iso)} ${monthShort(iso)}, ${weekdayShort(iso)}${isToday ? ', bugun' : ''}${
              hasSessions ? '' : ', seans yoʻq'
            }`}
            data-date={iso}
            data-day-status={status}
            data-selected={isSelected ? 'true' : 'false'}
            onClick={() => {
              selectDate(iso)
              onSelect?.(iso)
            }}
            className={`relative flex h-12 w-[3.6rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out-expo)] active:scale-[0.96] ${
              isSelected
                ? 'border-beam-300/70 bg-beam-500 text-abyss'
                : status === 'past'
                  ? 'border-white/5 bg-white/[0.015] text-ink-faint/70'
                  : hasSessions
                    ? 'border-white/10 bg-white/[0.04] text-ink-muted hover:border-white/20 hover:bg-white/[0.08] hover:text-ink'
                    : 'border-white/5 bg-white/[0.02] text-ink-faint'
            }`}
          >
            <span
              className={`text-[10px] leading-none font-medium tracking-wide ${
                isSelected ? 'text-abyss/70' : ''
              }`}
            >
              {weekdayShort(iso)}
            </span>
            <span className={`font-mono text-sm leading-none tabular ${isSelected ? 'font-bold' : 'font-semibold'}`}>
              {dayOfMonth(iso)}
            </span>
            <span
              className={`text-[8px] leading-none font-semibold tracking-wide uppercase ${
                isToday ? (isSelected ? 'text-abyss/70' : 'text-beam-300') : 'text-transparent'
              }`}
            >
              {isToday ? 'Bugun' : '·'}
            </span>
            {!hasSessions && !isSelected ? (
              <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-1 rounded-full bg-white/20" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
