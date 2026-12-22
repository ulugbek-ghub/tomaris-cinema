import { toast } from 'sonner'

import { formatUzs } from '@/domain/format'
import { dayMonthWeekday } from '@/lib/dates'
import type { BookingDetail } from '@/lib/api'
import { useProgrammeStore } from '@/stores/programme-store'
import type { AgeCategory } from '@/domain/types'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'

const CATEGORY_LABEL: Record<AgeCategory, string> = {
  under3: '3 yoshgacha',
  child: '3–7 yosh',
  adult: '8+',
}

/**
 * The ticket. Shown right after a successful payment and any time later from
 * "Chiptalarim". The booking code is the thing the customer needs at the door,
 * so it is the largest element on the sheet.
 */
export function TicketSheet({ booking, onClose }: { booking: BookingDetail | null; onClose: () => void }) {
  const cinema = useProgrammeStore((state) => state.data?.cinema)
  const paid = booking?.status === 'paid'

  const copy = async () => {
    if (booking === null || cinema === undefined) return
    const text = `${booking.reference} · ${booking.film?.title ?? ''} · ${booking.session?.date ?? ''} ${booking.session?.time ?? ''} · ${booking.seats
      .map((seat) => seat.seatId)
      .join(', ')}`
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Nusxa olindi', { description: booking.reference })
    } catch {
      toast.error('Nusxa olib boʻlmadi')
    }
  }

  return (
    <BottomSheet open={booking !== null} onClose={onClose} title={paid ? 'Chiptangiz tayyor' : 'Bandlash'}>
      {booking === null ? null : (
        <div className="flex flex-col gap-4" data-ticket-sheet>
          <div
            className={`flex items-start gap-3 rounded-2xl border px-3.5 py-3 ${
              paid ? 'border-success/30 bg-success/[0.08]' : 'border-warning/30 bg-warning/[0.08]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${
                paid ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'
              }`}
            >
              {paid ? (
                <svg viewBox="0 0 20 20" className="size-4" fill="none">
                  <path d="M4.5 10.5 8.5 14l7-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" className="size-4" fill="none">
                  <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M10 6.5V10l2.2 1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )}
            </span>
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${paid ? 'text-success' : 'text-warning'}`}>
                {paid
                  ? 'Toʻlov tasdiqlandi'
                  : booking.status === 'pending'
                    ? 'Toʻlov kutilmoqda'
                    : booking.status === 'expired'
                      ? 'Bandlash muddati tugagan'
                      : 'Bandlash bekor qilingan'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {paid
                  ? 'Kirishda ushbu bandlash kodini kassirga koʻrsating.'
                  : booking.status === 'pending'
                    ? 'Toʻlovni yakunlamaguningizcha oʻrinlar vaqtincha ushlab turiladi.'
                    : 'Bu bandlash boʻyicha oʻrinlar boʻshatilgan.'}
              </p>
            </div>
          </div>

          {/* The code. */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-beam-500/35 bg-beam-500/[0.06] px-4 py-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.14em] text-beam-300/80 uppercase">Bandlash kodi</p>
              <p className="mt-1 font-mono text-2xl leading-none font-bold tracking-[0.08em] text-ink tabular" data-ticket-reference>
                {booking.reference}
              </p>
            </div>
            <Button variant="glass" size="sm" onClick={() => void copy()}>
              Nusxa
            </Button>
          </div>

          {booking.film && booking.session ? (
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <p className="font-display text-sm leading-snug font-semibold text-ink">{booking.film.title}</p>
              <p className="mt-1.5 text-xs text-ink-muted tabular">
                <span className="font-mono font-bold text-beam-200">{booking.session.time}</span> ·{' '}
                {dayMonthWeekday(booking.session.date)} · {booking.session.format} · {booking.session.hall}-zal
              </p>

              <dl className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {booking.seats.map((seat) => (
                  <div key={seat.seatId} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <dt className="flex items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-lg bg-beam-500/12 font-mono text-[10px] font-bold text-beam-200">
                        {seat.seatId.replace('-', '')}
                      </span>
                      <span className="text-ink-muted">
                        {seat.seatId.replace('-', '-qator, ')}-oʻrin · {CATEGORY_LABEL[seat.category]}
                      </span>
                    </dt>
                    <dd className="font-mono font-semibold text-ink tabular">
                      {seat.unitPriceUzs === 0 ? 'Bepul' : formatUzs(seat.unitPriceUzs)}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-1 flex items-baseline justify-between border-t border-white/[0.08] pt-3">
                <span className="text-xs text-ink-faint">Jami · {booking.customerName}</span>
                <span className="font-display text-lg font-bold text-ink tabular">{formatUzs(booking.totalUzs)}</span>
              </div>
            </div>
          ) : null}

          {cinema ? (
            <p className="text-center text-[11px] leading-relaxed text-ink-faint">
              Savollar boʻlsa:{' '}
              <a href={cinema.phoneHref} className="font-mono font-semibold text-beam-200 tabular">
                {cinema.phone}
              </a>{' '}
              · Telegram {cinema.telegram}
            </p>
          ) : null}

          <Button variant="primary" size="lg" onClick={onClose} className="w-full">
            Yopish
          </Button>
        </div>
      )}
    </BottomSheet>
  )
}
