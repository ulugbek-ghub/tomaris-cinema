import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { formatUzs, formatUzsAmount } from '@/domain/format'
import type { AdminBooking, BookingStatus } from '@/lib/api'
import { api, ApiError } from '@/lib/api'
import { dayMonthWeekday } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { ConfirmButton, StatusPill } from './admin-ui'

const FILTERS: { value: 'all' | BookingStatus; label: string }[] = [
  { value: 'all', label: 'Barchasi' },
  { value: 'paid', label: 'Toʻlangan' },
  { value: 'pending', label: 'Kutilmoqda' },
  { value: 'expired', label: 'Muddati tugagan' },
  { value: 'cancelled', label: 'Bekor qilingan' },
]

export function AdminBookings({
  version,
  onUnauthorized,
  onChanged,
}: {
  version: number
  onUnauthorized: () => void
  onChanged: () => void
}) {
  const [status, setStatus] = useState<'all' | BookingStatus>('all')
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const refresh = useCallback(() => {
    setError(null)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    api.admin
      .bookings({ status })
      .then((result) => {
        if (cancelled) return
        setBookings(result.bookings)
        setError(null)
      })
      .catch((thrown: unknown) => {
        if (cancelled) return
        if (thrown instanceof ApiError && thrown.status === 401) {
          onUnauthorized()
          return
        }
        setError(thrown instanceof ApiError ? thrown.message : 'Bandlashlarni yuklab boʻlmadi')
      })
    return () => {
      cancelled = true
    }
  }, [status, version, attempt, onUnauthorized])

  const cancel = async (booking: AdminBooking) => {
    setCancelling(booking.reference)
    try {
      await api.admin.cancelBooking(booking.reference)
      toast.success('Bandlash bekor qilindi', { description: `${booking.reference} — oʻrinlar boʻshatildi` })
      onChanged()
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) {
        onUnauthorized()
        return
      }
      toast.error('Bekor qilib boʻlmadi', {
        description: thrown instanceof ApiError ? thrown.message : 'Qayta urinib koʻring',
      })
    } finally {
      setCancelling(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Holat boʻyicha filtr" className="flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => {
            const active = filter.value === status
            return (
              <button
                key={filter.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setStatus(filter.value)
                  setError(null)
                }}
                className={`inline-flex h-9 items-center rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-beam-300/70 bg-beam-500 text-abyss'
                    : 'border-white/10 bg-white/[0.03] text-ink-muted hover:border-white/20 hover:bg-white/[0.06] hover:text-ink'
                }`}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
        <Button
          variant="quiet"
          size="sm"
          onClick={refresh}
        >
          Yangilash
        </Button>
      </div>

      {error !== null ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/[0.08] px-4 py-3 text-[13px] text-destructive"
        >
          <span>{error}</span>
          <Button
            variant="quiet"
            size="sm"
            onClick={refresh}
          >
            Qayta urinish
          </Button>
        </div>
      ) : null}

      {bookings === null ? (
        <div aria-busy="true" className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-5 py-10 text-center text-sm text-ink-muted">
          Bu filtr boʻyicha bandlashlar topilmadi.
        </p>
      ) : (
        <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          <ul className="divide-y divide-white/[0.06]">
            {bookings.map((booking) => {
              const canCancel = booking.status === 'pending'
              return (
                <li
                  key={booking.reference}
                  data-admin-booking={booking.reference}
                  className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono text-xs font-bold text-beam-200">{booking.reference}</span>
                      <span className="text-sm font-semibold text-ink">{booking.customerName}</span>
                      <StatusPill status={booking.status} />
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      <span className="font-medium text-ink">{booking.filmTitle}</span>
                      {' · '}
                      {dayMonthWeekday(booking.date)}, <span className="font-mono font-semibold">{booking.time}</span>
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">
                      Oʻrinlar:{' '}
                      <span className="font-mono font-semibold text-ink-muted">{booking.seats.join(', ')}</span>
                      {' · '}
                      <a href={`tel:${booking.phone}`} className="font-mono text-ink-muted hover:text-beam-200">
                        {booking.phone}
                      </a>
                      {' · '}
                      {booking.provider === 'demo' ? 'Demo toʻlov' : 'Stripe'}
                      {booking.paidAt !== undefined
                        ? ` · toʻlangan ${new Date(booking.paidAt).toLocaleString('uz-UZ', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-ink tabular">
                      {formatUzs(booking.totalUzs)}
                    </span>
                    {canCancel ? (
                      <ConfirmButton
                        label="Bekor qilish"
                        confirmLabel="Ha, bekor qilish"
                        busy={cancelling === booking.reference}
                        onConfirm={() => void cancel(booking)}
                      />
                    ) : booking.status === 'paid' ? (
                      <span
                        className="text-[11px] text-ink-faint"
                        title={`${formatUzsAmount(booking.totalUzs)} soʻm — qaytarish qoʻlda amalga oshiriladi`}
                      >
                        qaytarish — qoʻlda
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
