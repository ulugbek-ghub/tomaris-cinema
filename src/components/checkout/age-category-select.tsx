import { formatUzs } from '@/domain/format'
import { ticketPriceUzs } from '@/domain/pricing'
import { AGE_CATEGORIES, type AgeCategory, type SeatId, type Showtime } from '@/domain/types'

const SHORT_LABELS: Record<AgeCategory, string> = {
  under3: '3 yoshgacha',
  child: '3–7 yosh',
  adult: '8+',
}

/**
 * Age-band picker for one ticket: a segmented control with the price each
 * band implies shown inline.
 */
export function AgeCategorySelect({
  session,
  value,
  onChange,
  groupName,
}: {
  session: Showtime
  value: AgeCategory
  onChange: (category: AgeCategory) => void
  groupName: string
}) {
  return (
    <div role="radiogroup" aria-label={`${groupName} yosh guruhi`} className="grid grid-cols-3 gap-1.5">
      {AGE_CATEGORIES.map((category) => {
        const isActive = category === value
        const price = ticketPriceUzs(session, category)

        return (
          <button
            key={category}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(category)}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-2 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out-expo)] active:scale-[0.97] ${
              isActive
                ? 'border-beam-500/50 bg-beam-500/15 text-beam-100'
                : 'border-white/10 bg-white/[0.03] text-ink-muted hover:border-white/20 hover:bg-white/[0.06] hover:text-ink'
            }`}
          >
            <span className="text-[11px] leading-none font-semibold">{SHORT_LABELS[category]}</span>
            <span className="font-mono text-[10px] leading-none tabular opacity-80">
              {price === 0 ? 'Bepul' : formatUzs(price)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** One line of the basket: which seat, who is in it, what it costs. */
export function SeatTicketRow({
  seatId,
  session,
  category,
  onCategoryChange,
  onRemove,
}: {
  seatId: SeatId
  session: Showtime
  category: AgeCategory
  onCategoryChange: (category: AgeCategory) => void
  onRemove: () => void
}) {
  const price = ticketPriceUzs(session, category)
  const [row = '', seatNumber = ''] = seatId.split('-')

  return (
    <li className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-beam-500/12 font-mono text-[11px] font-bold text-beam-200">
            {row}
            {seatNumber}
          </span>
          <span className="font-mono text-sm font-bold tabular text-ink">
            {price === 0 ? <span className="text-success">Bepul</span> : formatUzs(price)}
          </span>
        </div>

        <button
          type="button"
          onClick={onRemove}
          aria-label={`${row}-${seatNumber} oʻrnini chiqarish`}
          className="grid size-9 place-items-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-white/[0.08] hover:text-ink active:scale-[0.92]"
        >
          <svg viewBox="0 0 20 20" className="size-3.5" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="mt-2.5">
        <AgeCategorySelect
          session={session}
          value={category}
          onChange={onCategoryChange}
          groupName={`${row}-${seatNumber}`}
        />
      </div>
    </li>
  )
}
