import { useEffect, useMemo } from 'react'
import { toast } from 'sonner'

import { formatUzs } from '@/domain/format'
import { bookingVerdict, MAX_SEATS_PER_BOOKING } from '@/domain/booking'
import { isEveningShow, priceCart } from '@/domain/pricing'
import { buildSeatMap } from '@/domain/seat-map'
import { dayMonthWeekday } from '@/lib/dates'
import { api, type BookingDetail } from '@/lib/api'
import { useBookingStore } from '@/stores/booking-store'
import { useProgrammeStore } from '@/stores/programme-store'
import { Button, IconButton } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Poster } from '@/components/ui/poster'
import { CheckoutSheet } from '@/components/checkout/checkout-sheet'
import { BookingActionBar } from './booking-action-bar'
import { ScreenArc } from './screen-arc'
import { SeatGrid } from './seat-grid'
import { SeatLegend } from './seat-legend'

/**
 * Pick a place in the room. Occupancy comes from the server (real paid seats
 * plus live holds) and is refreshed when the map opens, every 15 seconds
 * while it stays open, and when the tab comes back to the foreground.
 */
export function SeatMapView({ onPaid }: { onPaid: (booking: BookingDetail) => void }) {
  const data = useProgrammeStore((state) => state.data)
  const setOccupied = useProgrammeStore((state) => state.setOccupied)
  const refresh = useProgrammeStore((state) => state.refresh)

  const sessionId = useBookingStore((state) => state.sessionId)
  const tickets = useBookingStore((state) => state.tickets)
  const checkoutOpen = useBookingStore((state) => state.checkoutOpen)
  const closeSession = useBookingStore((state) => state.closeSession)
  const toggleSeatFromStore = useBookingStore((state) => state.toggleSeat)
  const removeSeat = useBookingStore((state) => state.removeSeat)
  const openCheckout = useBookingStore((state) => state.openCheckout)
  const closeCheckout = useBookingStore((state) => state.closeCheckout)
  const clearSelection = useBookingStore((state) => state.clearSelection)

  const layout = useMemo(() => buildSeatMap(), [])

  const session = data?.sessions.find((entry) => entry.id === sessionId)
  const film = data?.films.find((entry) => entry.id === session?.movieId)

  const occupied = useMemo(() => {
    const ids = sessionId !== null ? data?.occupied[sessionId] : undefined
    return new Set(ids ?? [])
  }, [data, sessionId])

  const selected = useMemo(() => new Set(tickets.map((ticket) => ticket.seatId)), [tickets])

  // Fresh data when the map opens, while it stays open, and on tab focus.
  useEffect(() => {
    if (sessionId === null) return
    void refresh()

    const pull = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const result = await api.occupied(sessionId)
        setOccupied(sessionId, result.occupied)
      } catch {
        // Transient network error: keep showing the last known map.
      }
    }
    const timer = window.setInterval(() => void pull(), 15_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [sessionId, refresh, setOccupied])

  // If a seat in the basket gets taken by someone else (or the hold expired),
  // drop it and say so instead of letting checkout fail on it later.
  useEffect(() => {
    if (sessionId === null || occupied.size === 0) return
    const lost = tickets.filter((ticket) => occupied.has(ticket.seatId))
    if (lost.length === 0) return
    for (const ticket of lost) removeSeat(ticket.seatId)
    toast.warning('Oʻrin band boʻldi', {
      description: `${lost.map((t) => t.seatId).join(', ')} boshqa mijoz tomonidan band qilindi.`,
    })
  }, [occupied, tickets, sessionId, removeSeat])

  if (data === null) return null

  if (session === undefined || film === undefined) {
    return (
      <section className="mx-auto max-w-2xl px-4 pt-16 sm:px-6">
        <EmptyState
          title="Seans topilmadi"
          description="Bu seans endi mavjud emas yoki vaqt oʻtib ketgan. Jadvaldan boshqa seansni tanlang."
          action={
            <Button onClick={closeSession} variant="primary">
              Jadvalga qaytish
            </Button>
          }
        />
      </section>
    )
  }

  const summary = priceCart(session, tickets)
  const verdict = bookingVerdict(summary.ticketCount, summary.totalUzs, film)
  const freeSeats = Math.max(0, data.seatsInHall - occupied.size)
  const evening = isEveningShow(session.time)

  const handleToggle = (seat: (typeof layout.rows)[number]['seats'][number]) => {
    const outcome = toggleSeatFromStore(seat, !occupied.has(seat.id))
    if (outcome === 'occupied') {
      toast.error('Bu oʻrin band qilingan', { description: 'Boshqa oʻrinni tanlab koʻring.' })
    }
    if (outcome === 'limit-reached') {
      toast.warning('Cheklov', {
        description: `Bir vaqtda ${MAX_SEATS_PER_BOOKING} tagacha bilet band qilishingiz mumkin.`,
      })
    }
  }

  return (
    <div className="pb-36 sm:pb-28">
      <section aria-labelledby="seatmap-title" className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-7 lg:px-8">
        <header className="flex items-start gap-3">
          <IconButton onClick={closeSession} aria-label="Afishaga qaytish" className="glass shrink-0">
            <svg viewBox="0 0 20 20" className="size-4.5" aria-hidden="true">
              <path
                d="M12 4l-6 6 6 6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </IconButton>

          <Poster film={film} className="aspect-[2/3] w-12 rounded-lg ring-1 ring-white/10 sm:w-14" />

          <div className="min-w-0 flex-1">
            <h1
              id="seatmap-title"
              className="font-display text-lg leading-tight font-bold tracking-tight text-pretty break-words text-ink"
            >
              {film.title}
            </h1>

            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted tabular">
              <span className="font-mono text-sm font-bold text-beam-200">{session.time}</span>
              <span aria-hidden="true" className="text-ink-faint">
                /
              </span>
              <span>{dayMonthWeekday(session.date)}</span>
              <span aria-hidden="true" className="text-ink-faint">
                ·
              </span>
              <span>
                {session.format} · {session.hall}-zal
              </span>
            </p>

            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-faint">
              <span className="font-mono font-semibold text-ink-muted tabular">
                {formatUzs(session.priceUzs)}
              </span>
              {evening ? (
                <span className="flex items-center gap-1.5 text-beam-300">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-beam-500" />
                  Kechki seans — toʻliq narx
                </span>
              ) : null}
              <span>{freeSeats} ta oʻrin boʻsh</span>
            </p>
          </div>
        </header>

        <div className="mt-8 sm:mt-10">
          <ScreenArc />
        </div>

        <div className="mt-6 sm:mt-8">
          <SeatGrid rows={layout.rows} occupied={occupied} selected={selected} onToggle={handleToggle} />
        </div>

        <p className="mt-3 text-center text-[11px] text-ink-faint sm:hidden">
          Qatorlarni chapga surib, barcha oʻrinlarni koʻring
        </p>

        <div className="mt-6">
          <SeatLegend />
        </div>
      </section>

      <BookingActionBar
        summary={summary}
        verdict={verdict}
        hasGroupMinimum={film.minGroupSize > 1}
        onProceed={openCheckout}
        onClear={clearSelection}
      />

      <CheckoutSheet open={checkoutOpen} onClose={closeCheckout} film={film} session={session} onPaid={onPaid} />
    </div>
  )
}
