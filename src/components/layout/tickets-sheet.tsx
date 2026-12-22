import { useState, type FormEvent } from 'react'

import { formatPhoneInput, formatUzs } from '@/domain/format'
import { dayMonthWeekday } from '@/lib/dates'
import { api, ApiError, type BookingDetail } from '@/lib/api'
import { validatePhone } from '@/lib/validation'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'

/**
 * "Chiptalarim": find bookings by the phone number used at checkout. Lists
 * upcoming tickets and upcoming holds; picking one opens the ticket sheet.
 */
export function TicketsSheet({
  onClose,
  onOpenTicket,
}: {
  onClose: () => void
  onOpenTicket: (booking: BookingDetail) => void
}) {
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [bookings, setBookings] = useState<BookingDetail[]>([])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid = validatePhone(phone)
    if (invalid !== null) {
      setError(invalid)
      return
    }
    setError(undefined)
    setLoading(true)
    try {
      const result = await api.lookupBookings(phone)
      setBookings(result.bookings)
      setSearched(true)
    } catch (thrown) {
      setError(thrown instanceof ApiError ? thrown.message : 'Qidirib boʻlmadi')
    } finally {
      setLoading(false)
    }
  }

  return (
    <BottomSheet open onClose={onClose} title="Chiptalarim">
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
        <Field
          label="Telefon raqami"
          value={phone}
          onChange={(event) => {
            setPhone(formatPhoneInput(event.target.value))
            if (error !== undefined) setError(undefined)
          }}
          {...(error !== undefined ? { error, tone: 'invalid' as const } : {})}
          hint="Chipta sotib olayotganda kiritgan raqamingiz"
          placeholder="+998 90 123 45 67"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
        />
        <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
          {loading ? 'Qidirilmoqda…' : 'Chiptalarni topish'}
        </Button>
      </form>

      {searched && bookings.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3.5 py-4 text-center text-xs leading-relaxed text-ink-muted">
          Bu raqamga bogʻlangan faol chipta topilmadi. Raqamni tekshirib, qayta urinib koʻring.
        </p>
      ) : null}

      {bookings.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-2">
          {bookings.map((booking) => (
            <li key={booking.reference}>
              <button
                type="button"
                onClick={() => onOpenTicket(booking)}
                className="flex w-full items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition-[background-color,border-color] hover:border-beam-500/35 hover:bg-white/[0.06] active:scale-[0.99]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{booking.film?.title ?? 'Seans'}</p>
                  <p className="mt-1 text-[11px] text-ink-muted tabular">
                    {booking.session ? `${dayMonthWeekday(booking.session.date)} · ${booking.session.time}` : ''} ·{' '}
                    {booking.seats.map((seat) => seat.seatId).join(', ')}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xs font-bold text-beam-200">{booking.reference}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-faint tabular">
                    {booking.status === 'paid' ? formatUzs(booking.totalUzs) : 'kutilmoqda'}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </BottomSheet>
  )
}
