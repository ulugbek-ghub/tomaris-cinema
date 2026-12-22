import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { formatUzs } from '@/domain/format'
import { countdown } from '@/lib/dates'
import { api, ApiError, type BookingDetail } from '@/lib/api'
import { Button } from '@/components/ui/button'

type Phase = 'ready' | 'processing' | 'declined' | 'expired' | 'error'

/**
 * Sandbox card payment, used while no Stripe key is configured.
 *
 * It is deliberately unmistakable: a "TEST" card, a note that no money moves,
 * and both outcomes a real card can produce (approve and decline). The server
 * still enforces the 15-minute hold and seat ownership — a payment approved
 * after the hold expired or after somebody else took the seat is rejected.
 */
export function DemoPayment({
  reference,
  amountUzs,
  expiresAt,
  onPaid,
  onCancel,
  onSeatLost,
}: {
  reference: string
  amountUzs: number
  expiresAt: string
  onPaid: (booking: BookingDetail) => void
  onCancel: () => void
  onSeatLost: () => void
}) {
  const [phase, setPhase] = useState<Phase>('ready')
  const [errorText, setErrorText] = useState('')
  const [left, setLeft] = useState(() => countdown(expiresAt))
  const cancelledRef = useRef(false)

  useEffect(() => {
    const tick = () => {
      const next = countdown(expiresAt)
      setLeft(next)
      if (next === '0:00') setPhase((current) => (current === 'ready' || current === 'declined' ? 'expired' : current))
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => {
      cancelledRef.current = true
      window.clearInterval(timer)
    }
  }, [expiresAt])

  const approve = async () => {
    if (phase === 'processing' || phase === 'expired') return
    setPhase('processing')
    setErrorText('')
    // A short, visible processing beat so the pending state reads as real.
    await new Promise((resolve) => setTimeout(resolve, 1200))
    try {
      const booking = await api.demoPay(reference)
      if (cancelledRef.current) return
      onPaid(booking)
    } catch (thrown) {
      if (cancelledRef.current) return
      if (thrown instanceof ApiError) {
        if (thrown.code === 'hold_expired') {
          setPhase('expired')
          return
        }
        if (thrown.code === 'seat_conflict') {
          toast.error('Oʻrin band qilindi', { description: thrown.message })
          onSeatLost()
          return
        }
        setErrorText(thrown.message)
        setPhase('error')
        return
      }
      setErrorText('Toʻlovni amalga oshirib boʻlmadi')
      setPhase('error')
    }
  }

  const decline = () => {
    if (phase !== 'ready') return
    setPhase('processing')
    window.setTimeout(() => {
      if (!cancelledRef.current) setPhase('declined')
    }, 900)
  }

  const cancel = async () => {
    try {
      await api.cancelBooking(reference)
    } catch {
      // The hold will expire on its own even if this request fails.
    }
    onCancel()
  }

  return (
    <div className="flex flex-col gap-4" data-demo-payment>
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-warning uppercase">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
          Demo rejim
        </span>
        <span className="font-mono text-[11px] text-ink-faint tabular">
          Oʻrinlar ushlab turiladi: <span className="font-semibold text-ink-muted">{left}</span>
        </span>
      </div>

      {/* Sandbox card artwork. */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(135deg,#2a2f45,#0e111d_60%,#3a2a12)] p-4 shadow-xl">
        <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-beam-500/20 blur-3xl" />
        <div className="flex items-start justify-between">
          <span className="text-[10px] font-bold tracking-[0.22em] text-white/60 uppercase">Sinov kartasi</span>
          <span className="font-display text-xs font-bold text-beam-200">Toʻmaris Pay</span>
        </div>
        <div className="mt-6 font-mono text-lg font-semibold tracking-[0.16em] text-ink tabular">4242 4242 4242 4242</div>
        <div className="mt-3 flex items-end justify-between font-mono text-[11px] text-ink-muted">
          <span>12/29</span>
          <span>CVC 123</span>
          <span className="text-white/50">DEMO</span>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
        <div>
          <p className="text-[11px] font-medium tracking-[0.08em] text-ink-faint uppercase">Toʻlov summasi</p>
          <p className="font-display text-2xl leading-tight font-bold text-ink tabular">{formatUzs(amountUzs)}</p>
        </div>
        <p className="text-right font-mono text-[11px] leading-relaxed text-ink-faint">
          {reference}
        </p>
      </div>

      {phase === 'declined' ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/[0.08] px-3.5 py-3">
          <p className="text-[13px] leading-tight font-semibold text-destructive">Karta rad etildi</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
            Bu sinov holati — haqiqiy kartada pul yechilmadi. Boshqa urinish uchun qayta tasdiqlang.
          </p>
        </div>
      ) : null}

      {phase === 'expired' ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/[0.08] px-3.5 py-3">
          <p className="text-[13px] leading-tight font-semibold text-destructive">Bandlash muddati tugadi</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
            Oʻrinlar boʻshatildi. Qaytadan oʻrin tanlab, qayta urinib koʻring.
          </p>
        </div>
      ) : null}

      {phase === 'error' ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/[0.08] px-3.5 py-3">
          <p className="text-[13px] leading-tight font-semibold text-destructive">Toʻlov amalga oshmadi</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{errorText}</p>
        </div>
      ) : null}

      <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-ink-faint">
        Bu — sinov (sandbox) toʻlovi: haqiqiy pul yechilmaydi va karta maʼlumotlari soʻralmaydi. Serverda{' '}
        <span className="font-semibold text-ink-muted">STRIPE_SECRET_KEY</span> sozlanganda mijoz Stripe&apos;ning
        xavfsiz toʻlov sahifasiga yoʻnaltiriladi.
      </p>

      {phase === 'expired' ? (
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button variant="primary" size="lg" onClick={onCancel} className="w-full sm:w-auto">
            Oʻrin tanlashga qaytish
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="primary"
            size="lg"
            onClick={() => void approve()}
            disabled={phase === 'processing'}
            className="w-full sm:flex-1"
          >
            {phase === 'processing'
              ? 'Tekshirilmoqda…'
              : phase === 'declined'
                ? 'Qayta tasdiqlash (demo)'
                : `Toʻlash · ${formatUzs(amountUzs)}`}
          </Button>
          <Button
            variant="quiet"
            size="lg"
            onClick={decline}
            disabled={phase === 'processing'}
            className="w-full sm:w-auto"
          >
            Rad etish (sinov)
          </Button>
          <Button
            variant="quiet"
            size="lg"
            onClick={() => void cancel()}
            disabled={phase === 'processing'}
            className="w-full sm:w-auto"
          >
            Bekor
          </Button>
        </div>
      )}
    </div>
  )
}
