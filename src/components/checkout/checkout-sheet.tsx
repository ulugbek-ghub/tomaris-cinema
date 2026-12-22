import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { formatPhoneInput, formatUzs } from '@/domain/format'
import { priceCart } from '@/domain/pricing'
import { dayMonthWeekday } from '@/lib/dates'
import { api, ApiError, type BookingDetail } from '@/lib/api'
import { validateName, validatePhone } from '@/lib/validation'
import { useBookingStore } from '@/stores/booking-store'
import { useProgrammeStore } from '@/stores/programme-store'
import type { AgeCategory, Film, ProgrammeSession, Showtime } from '@/domain/types'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Poster } from '@/components/ui/poster'
import { SeatTicketRow } from './age-category-select'
import { DemoPayment } from './demo-payment'

interface FieldErrors {
  name?: string | undefined
  phone?: string | undefined
}

/**
 * Checkout: customer details + age bands first, then payment.
 *
 * With Stripe configured the submit creates a pending booking (seats held for
 * 15 minutes) and sends the browser to Stripe Checkout. Without a key the
 * sheet moves to the in-app demo payment step. Either way the price is
 * computed again on the server — the number shown here is only a preview.
 */
export function CheckoutSheet({
  open,
  onClose,
  film,
  session,
  onPaid,
}: {
  open: boolean
  onClose: () => void
  film: Film
  session: ProgrammeSession
  onPaid: (booking: BookingDetail) => void
}) {
  const tickets = useBookingStore((state) => state.tickets)
  const setAgeCategory = useBookingStore((state) => state.setAgeCategory)
  const removeSeat = useBookingStore((state) => state.removeSeat)
  const finishBooking = useBookingStore((state) => state.finishBooking)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<{ title: string; description: string } | null>(null)
  const [demo, setDemo] = useState<{ reference: string; totalUzs: number; expiresAt: string } | null>(null)

  const payments = useProgrammeStore((state) => state.data?.payments)
  const refresh = useProgrammeStore((state) => state.refresh)
  const summary = priceCart(session as Showtime, tickets)

  const handleSeatConflict = (seats?: string[]) => {
    setSubmitError({
      title: 'Oʻrin band qilingan',
      description: `${seats && seats.length > 0 ? `${seats.join(', ')} — ` : ''}tanlagan oʻrinlardan biri sizdan oldin band qilindi. Iltimos, boshqa oʻrin tanlang.`,
    })
    toast.error('Oʻrin band qilingan', { description: 'Band qilingan oʻrinlar xaritada yangilandi.' })
    void refresh()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    const nameError = validateName(name)
    const phoneError = validatePhone(phone)
    if (nameError !== null || phoneError !== null) {
      setErrors({
        ...(nameError !== null ? { name: nameError } : {}),
        ...(phoneError !== null ? { phone: phoneError } : {}),
      })
      toast.error('Maʼlumotni tekshiring', { description: 'Ism va telefon raqamini toʻgʻriroq kiriting.' })
      return
    }

    setErrors({})
    setSubmitError(null)
    setSubmitting(true)

    try {
      const result = await api.createBooking({
        sessionId: session.id,
        name,
        phone,
        seats: tickets.map((ticket) => ({ seatId: ticket.seatId, category: ticket.category })),
      })

      if (result.provider === 'stripe' && result.checkoutUrl !== null) {
        // Full navigation to Stripe's hosted payment page.
        window.location.assign(result.checkoutUrl)
        return
      }
      setDemo({ reference: result.reference, totalUzs: result.totalUzs, expiresAt: result.expiresAt })
    } catch (thrown) {
      if (thrown instanceof ApiError) {
        if (thrown.code === 'seat_conflict') {
          handleSeatConflict(thrown.seats)
        } else if (thrown.code === 'validation' && thrown.fields !== undefined) {
          setErrors({
            ...(thrown.fields.name !== undefined ? { name: thrown.fields.name } : {}),
            ...(thrown.fields.phone !== undefined ? { phone: thrown.fields.phone } : {}),
          })
        } else {
          setSubmitError({ title: 'Bandlashni yakunlab boʻlmadi', description: thrown.message })
          toast.error('Bandlashni yakunlab boʻlmadi', { description: thrown.message })
        }
      } else {
        setSubmitError({ title: 'Bandlashni yakunlab boʻlmadi', description: 'Qayta urinib koʻring.' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handlePaid = (booking: BookingDetail) => {
    setName('')
    setPhone('')
    setDemo(null)
    void refresh()
    // Leave the seat map and close this sheet; the ticket sheet takes over.
    finishBooking()
    onPaid(booking)
  }

  const close = () => {
    if (submitting) return
    setSubmitError(null)
    if (demo === null) onClose()
    else onClose()
  }

  return (
    <BottomSheet open={open} onClose={close} title={demo ? 'Toʻlov' : 'Chiptani rasmiylashtirish'} size="lg">
      {/* What is being booked, restated at the point of commitment. */}
      <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
        <Poster film={film} className="aspect-[2/3] w-11 rounded-lg ring-1 ring-white/10" />
        <div className="min-w-0 flex-1">
          {/* The title gets the full column so long names are never cut off. */}
          <p className="font-display text-sm leading-snug font-semibold text-pretty text-ink">{film.title}</p>
          <p className="mt-1 text-xs text-ink-muted tabular">
            {dayMonthWeekday(session.date)} · {session.time} · {session.hall}-zal
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 border-t border-white/[0.06] pt-2">
            <span className="text-[10px] font-medium tracking-[0.08em] text-ink-faint uppercase">Jami</span>
            <span className="ml-auto font-display text-lg leading-none font-bold whitespace-nowrap text-ink tabular">
              {formatUzs(demo?.totalUzs ?? summary.totalUzs)}
            </span>
          </div>
        </div>
      </div>

      {demo !== null ? (
        <div className="mt-4">
          <DemoPayment
            reference={demo.reference}
            amountUzs={demo.totalUzs}
            expiresAt={demo.expiresAt}
            onPaid={handlePaid}
            onCancel={() => {
              setDemo(null)
              onClose()
            }}
            onSeatLost={() => {
              setDemo(null)
              handleSeatConflict()
              onClose()
            }}
          />
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-4">
          <fieldset>
            <legend className="text-[11px] font-semibold tracking-[0.1em] text-ink-faint uppercase">
              Xaridor maʼlumotlari
            </legend>

            <div className="mt-2.5 grid gap-x-3 sm:grid-cols-2">
              <Field
                label="Ism-familiya"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (errors.name !== undefined) setErrors((prev) => ({ ...prev, name: undefined }))
                }}
                {...(errors.name !== undefined ? { error: errors.name, tone: 'invalid' as const } : {})}
                placeholder="Sardor Karimov"
                autoComplete="name"
                enterKeyHint="next"
              />
              <Field
                label="Telefon"
                value={phone}
                onChange={(event) => {
                  setPhone(formatPhoneInput(event.target.value))
                  if (errors.phone !== undefined) setErrors((prev) => ({ ...prev, phone: undefined }))
                }}
                {...(errors.phone !== undefined ? { error: errors.phone, tone: 'invalid' as const } : {})}
                hint="Chipta kodi shu raqamga bogʻlanadi"
                placeholder="+998 90 123 45 67"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
              />
            </div>
          </fieldset>

          <fieldset className="mt-3">
            <legend className="text-[11px] font-semibold tracking-[0.1em] text-ink-faint uppercase">
              Har bir bilet uchun yosh
            </legend>

            <ul className="mt-2.5 flex flex-col gap-2">
              {tickets.map((ticket) => (
                <SeatTicketRow
                  key={ticket.seatId}
                  seatId={ticket.seatId}
                  session={session}
                  category={ticket.category}
                  onCategoryChange={(category: AgeCategory) => setAgeCategory(ticket.seatId, category)}
                  onRemove={() => removeSeat(ticket.seatId)}
                />
              ))}
            </ul>

            <p className="mt-2.5 flex gap-2 text-[11px] leading-relaxed text-ink-faint">
              <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-beam-500/60" />
              <span>
                3–7 yosh uchun 40 000 soʻm yassi narx faqat kunduzi seanslarda. 18:00 dan keyingi
                seanslarda toʻliq narx. 3 yoshdan kichik bolalar har doim bepul.
              </span>
            </p>
          </fieldset>

          {submitError !== null ? (
            <div
              role="alert"
              data-submit-error
              className="mt-4 flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/[0.08] px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="text-[13px] leading-tight font-semibold text-destructive">{submitError.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{submitError.description}</p>
              </div>
            </div>
          ) : null}

          {summary.savedUzs > 0 ? (
            <p className="mt-4 font-mono text-[11px] font-semibold text-success tabular">
              {formatUzs(summary.savedUzs)} tejildi
            </p>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-ink-faint">
              {payments?.provider === 'stripe'
                ? 'Toʻlov Stripe ning xavfsiz sahifasida amalga oshiriladi. Oʻrinlar 15 daqiqa ushlab turiladi.'
                : 'Sinov rejimi: toʻlov demo sahifasida tasdiqlanadi. Oʻrinlar 15 daqiqa ushlab turiladi.'}
            </p>
            <Button type="submit" variant="primary" size="lg" disabled={submitting} className="shrink-0">
              {submitting
                ? 'Band qilinmoqda…'
                : payments?.provider === 'stripe'
                  ? `Stripe orqali toʻlash · ${formatUzs(summary.totalUzs)}`
                  : `Toʻlovga oʻtish · ${formatUzs(summary.totalUzs)}`}
            </Button>
          </div>
        </form>
      )}
    </BottomSheet>
  )
}
