import { useCallback, useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'

import { ProjectorAmbient } from '@/components/layout/projector-ambient'
import { SiteFooter } from '@/components/layout/site-footer'
import { TicketsSheet } from '@/components/layout/tickets-sheet'
import { TopNav } from '@/components/layout/top-nav'
import { TicketSheet } from '@/components/checkout/ticket-sheet'
import { ScheduleView } from '@/components/schedule/movie-grid'
import { SeatMapView } from '@/components/seats/seat-map-view'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { AdminApp } from '@/admin/admin-app'
import { localDayOf } from '@/lib/dates'
import { api, type BookingDetail } from '@/lib/api'
import { ADMIN_PATH, clearQueryParam, usePathname } from '@/lib/router'
import { useBookingStore } from '@/stores/booking-store'
import { useProgrammeStore } from '@/stores/programme-store'

export function App() {
  const pathname = usePathname()
  return (
    <>
      <ProjectorAmbient />
      {pathname === ADMIN_PATH ? <AdminApp /> : <PublicApp />}
      <Toaster
        position="top-center"
        theme="dark"
        visibleToasts={3}
        offset={16}
        mobileOffset={12}
        toastOptions={{
          classNames: {
            toast: 'glass glass-edge !rounded-2xl !border-white/10 !text-ink !shadow-2xl',
            title: '!font-sans !text-sm !font-semibold',
            description: '!text-xs !text-ink-muted',
            actionButton: '!bg-beam-500 !text-abyss !rounded-full !font-semibold',
          },
        }}
      />
    </>
  )
}

/**
 * The public site: schedule → seat map → checkout → ticket, all driven by the
 * server programme. Also finishes the Stripe redirect (`?paid=…` /
 * `?cancelled=…`) before anything else can be interacted with.
 */
function PublicApp() {
  const status = useProgrammeStore((state) => state.status)
  const data = useProgrammeStore((state) => state.data)
  const error = useProgrammeStore((state) => state.error)
  const load = useProgrammeStore((state) => state.load)
  const refresh = useProgrammeStore((state) => state.refresh)

  const selectedDate = useBookingStore((state) => state.selectedDate)
  const sessionId = useBookingStore((state) => state.sessionId)
  const selectDate = useBookingStore((state) => state.selectDate)

  const [ticket, setTicket] = useState<BookingDetail | null>(null)
  const [ticketsOpen, setTicketsOpen] = useState(false)
  // True from the first render when Stripe just redirected back with `?paid=`.
  const [confirming, setConfirming] = useState(() => new URLSearchParams(window.location.search).has('paid'))
  const returnHandled = useRef(false)
  const lastRefresh = useRef(0)

  // Initial load.
  useEffect(() => {
    if (status === 'idle') void load()
  }, [status, load])

  // Finish a Stripe redirect once.
  useEffect(() => {
    if (returnHandled.current) return
    const params = new URLSearchParams(window.location.search)
    const paid = params.get('paid')
    const cancelled = params.get('cancelled')
    if (paid === null && cancelled === null) return
    returnHandled.current = true

    if (paid !== null) {
      clearQueryParam('paid')
      api
        .confirmBooking(paid)
        .then((detail) => {
          if (detail.status === 'paid') {
            setTicket(detail)
            toast.success('Toʻlov tasdiqlandi', { description: `Bandlash kodi: ${detail.reference}` })
          } else if (detail.status === 'pending') {
            setTicket(detail)
            toast.info('Toʻlov hali tasdiqlanmadi', {
              description: 'Agar hisobingizdan pul yechilgan boʻlsa, birozdan soʻng "Chiptalarim" boʻlimida paydo boʻladi.',
              duration: 8000,
            })
          } else {
            toast.error('Bandlash yakunlanmadi', { description: 'Oʻrinlar boʻshatildi. Qayta urinib koʻring.' })
          }
        })
        .catch((thrown: unknown) => {
          toast.error('Toʻlovni tasdiqlab boʻlmadi', {
            description: thrown instanceof Error ? thrown.message : undefined,
          })
        })
        .finally(() => {
          setConfirming(false)
          void refresh()
        })
    }
    if (cancelled !== null) {
      clearQueryParam('cancelled')
      api
        .cancelBooking(cancelled)
        .catch(() => undefined)
        .finally(() => {
          toast.info('Toʻlov bekor qilindi', { description: 'Oʻrinlar boʻshatildi.' })
          void refresh()
        })
    }
  }, [refresh])

  // Default day: today if it has sessions, otherwise the next day that does.
  useEffect(() => {
    if (data === null) return
    const today = localDayOf(data.now)
    const hasSessions = (iso: string) => data.sessions.some((session) => session.date === iso)
    if (selectedDate !== null && data.days.includes(selectedDate) && selectedDate >= today) return
    const firstWithSessions = data.days.find((iso) => iso >= today && hasSessions(iso))
    selectDate(firstWithSessions ?? (data.days.includes(today) ? today : (data.days[0] ?? today)))
  }, [data, selectedDate, selectDate])

  // Refresh when the tab comes back (throttled), so a schedule left open in a
  // phone browser is not stale hours later.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRefresh.current < 20_000) return
      lastRefresh.current = Date.now()
      void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const openTicket = useCallback((booking: BookingDetail) => {
    setTicketsOpen(false)
    setTicket(booking)
  }, [])

  const retry = () => {
    useProgrammeStore.setState({ status: 'idle' })
    void load()
  }

  if (data === null) {
    return (
      <>
        <TopNav onOpenTickets={() => setTicketsOpen(true)} />
        <main id="main" className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
          {status === 'error' ? (
            <EmptyState
              title="Maʼlumotni yuklab boʻlmadi"
              description={error ?? 'Server bilan aloqa yoʻq. Internetni tekshirib, qayta urinib koʻring.'}
              action={
                <Button variant="primary" onClick={retry}>
                  Qayta urinish
                </Button>
              }
            />
          ) : (
            <div aria-busy="true" aria-label="Yuklanmoqda" className="flex flex-col gap-4">
              <div className="h-8 w-56 animate-pulse rounded-xl bg-white/[0.05]" />
              {[0, 1, 2].map((i) => (
                <div key={i} className="glass h-44 animate-pulse rounded-[var(--radius-card)] opacity-70" />
              ))}
            </div>
          )}
        </main>
      </>
    )
  }

  return (
    <>
      <TopNav onOpenTickets={() => setTicketsOpen(true)} />

      <main id="main">
        {sessionId !== null ? <SeatMapView onPaid={openTicket} /> : <ScheduleView />}
      </main>

      {sessionId === null ? <SiteFooter /> : null}

      <TicketSheet booking={ticket} onClose={() => setTicket(null)} />
      {ticketsOpen ? (
        <TicketsSheet onClose={() => setTicketsOpen(false)} onOpenTicket={openTicket} />
      ) : null}

      {confirming ? (
        <div
          role="status"
          className="fixed inset-0 z-50 grid place-items-center bg-abyss/80 backdrop-blur-sm"
        >
          <div className="glass glass-edge flex items-center gap-3 rounded-2xl px-5 py-4">
            <span className="size-4 animate-spin rounded-full border-2 border-beam-500 border-t-transparent" />
            <span className="text-sm font-medium text-ink">Toʻlov tasdiqlanmoqda…</span>
          </div>
        </div>
      ) : null}
    </>
  )
}
