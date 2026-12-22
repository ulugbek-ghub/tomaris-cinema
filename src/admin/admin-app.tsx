import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { api, ApiError, type AdminOverview as OverviewData, type AdminProgrammeData, type PaymentInfo } from '@/lib/api'
import { localDayOf } from '@/lib/dates'
import { Brand } from '@/components/layout/brand'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { AdminLogin } from './admin-login'
import { AdminOverview } from './admin-overview'
import { AdminSchedule } from './admin-schedule'
import { AdminFilms } from './admin-films'
import { AdminBookings } from './admin-bookings'

type Auth = 'checking' | 'locked' | 'open'
type Tab = 'overview' | 'schedule' | 'films' | 'bookings'

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Boshqaruv' },
  { id: 'schedule', label: 'Repertuar' },
  { id: 'films', label: 'Filmlar' },
  { id: 'bookings', label: 'Bandlashlar' },
]

export function AdminApp() {
  const [auth, setAuth] = useState<Auth>('checking')
  const [tab, setTab] = useState<Tab>('overview')
  const [version, setVersion] = useState(0)

  const lock = useCallback(() => setAuth('locked'), [])
  const reload = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    api.admin
      .me()
      .then(() => {
        if (!cancelled) setAuth('open')
      })
      .catch(() => {
        if (!cancelled) setAuth('locked')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    document.title = 'Boshqaruv paneli · Toʻmaris Cinema'
    return () => {
      document.title = 'Toʻmaris Cinema'
    }
  }, [])

  if (auth === 'checking') {
    return (
      <main className="grid min-h-[100dvh] place-items-center px-4">
        <div role="status" className="flex items-center gap-3 text-sm text-ink-muted">
          <span className="size-4 animate-spin rounded-full border-2 border-beam-500 border-t-transparent" />
          Tekshirilmoqda…
        </div>
      </main>
    )
  }

  if (auth === 'locked') {
    return <AdminLogin onUnlock={() => setAuth('open')} />
  }

  return (
    <AdminShell
      tab={tab}
      onTab={setTab}
      onLock={lock}
      onChanged={reload}
      onSignOut={async () => {
        try {
          await api.admin.logout()
        } catch {
          // Clearing the cookie is best-effort; the session expires on its own.
        }
        setAuth('locked')
      }}
    >
      {tab === 'overview' ? <OverviewTab version={version} onUnauthorized={lock} /> : null}
      {tab === 'schedule' ? <ScheduleTab version={version} onUnauthorized={lock} onChanged={reload} /> : null}
      {tab === 'films' ? <FilmsTab version={version} onUnauthorized={lock} onChanged={reload} /> : null}
      {tab === 'bookings' ? (
        <AdminBookings version={version} onUnauthorized={lock} onChanged={reload} />
      ) : null}
    </AdminShell>
  )
}

function AdminShell({
  tab,
  onTab,
  onLock,
  onChanged,
  onSignOut,
  children,
}: {
  tab: Tab
  onTab: (tab: Tab) => void
  onLock: () => void
  onChanged: () => void
  onSignOut: () => void
  children: ReactNode
}) {
  const [clock, setClock] = useState(() => new Date())
  const [payments, setPayments] = useState<PaymentInfo | null>(null)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    api.admin
      .overview()
      .then((data) => {
        if (!cancelled) setPayments(data.payments)
      })
      .catch((thrown: unknown) => {
        if (thrown instanceof ApiError && thrown.status === 401) onLock()
      })
    return () => {
      cancelled = true
    }
  }, [onLock])

  const resetWeek = async () => {
    setResetting(true)
    try {
      await api.admin.reset()
      toast.success('Repertuar tiklandi', {
        description: 'Jadval bosma repertuar asosida qayta yaratildi. Toʻlangan biletlar saqlanib qoldi.',
      })
      onTab('schedule')
      onChanged()
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 401) {
        onLock()
        return
      }
      toast.error('Tiklab boʻlmadi', {
        description: thrown instanceof ApiError ? thrown.message : 'Qayta urinib koʻring',
      })
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-abyss/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[92rem] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <a href="/" className="shrink-0 rounded-lg" aria-label="Toʻmaris Cinema — mijozlar sayti">
            <Brand />
          </a>
          <span className="rounded-full border border-beam-500/30 bg-beam-500/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-beam-200 uppercase">
            Admin panel
          </span>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
            {payments !== null ? (
              <span
                title={
                  payments.provider === 'stripe'
                    ? 'Stripe test rejimi ulangan'
                    : 'Stripe kaliti sozlanmagan — toʻlovlar demo rejimda qabul qilinadi'
                }
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:inline-flex ${
                  payments.provider === 'stripe'
                    ? 'border-success/35 bg-success/10 text-success'
                    : 'border-warning/35 bg-warning/10 text-warning'
                }`}
              >
                <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                {payments.provider === 'stripe' ? 'Stripe' : 'Demo toʻlov'}
              </span>
            ) : null}
            <span className="hidden font-mono text-xs text-ink-faint tabular md:inline">
              {clock.toLocaleString('uz-UZ', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            <a
              href="/"
              className="inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              Sayt
            </a>
            <Button variant="quiet" size="sm" onClick={() => void onSignOut()}>
              Chiqish
            </Button>
          </div>

          <nav
            aria-label="Admin boʻlimlari"
            className="order-last flex w-full flex-wrap gap-1 pb-0.5 sm:order-none sm:w-auto sm:flex-nowrap sm:pl-2"
          >
            {TABS.map((item) => {
              const active = item.id === tab
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onTab(item.id)}
                  className={`inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold transition-colors sm:h-9 sm:px-3.5 sm:text-[13px] ${
                    active ? 'bg-beam-500 text-abyss' : 'text-ink-muted hover:bg-white/[0.06] hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-[92rem] flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {children}

        {tab === 'schedule' || tab === 'overview' ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[11px] leading-relaxed text-ink-faint">
            <p>
              <span className="font-semibold text-ink-muted">Eslatma:</span> har kuni 00:00 da keyingi kun uchun
              seanslar bosma repertuar asosida avtomatik qoʻshiladi. Tahrirlagan kunlaringiz saqlanib qoladi.
            </p>
            <ResetWeekButton busy={resetting} onConfirm={() => void resetWeek()} />
          </div>
        ) : null}
      </main>
    </div>
  )
}

function ResetWeekButton({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  if (!armed) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setArmed(true)}
        className="inline-flex h-8 shrink-0 items-center rounded-full border border-white/10 px-3.5 text-xs font-semibold text-ink-muted transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
      >
        Repertuarni boshlangʻich holatga qaytarish
      </button>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-destructive">
        Barcha boʻsh seanslar oʻchiriladi va bosma jadval qaytadan tiklanadi. Toʻlangan biletlar saqlanadi.
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className="inline-flex h-8 shrink-0 items-center rounded-full bg-destructive px-3.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
      >
        {busy ? 'Tiklanmoqda…' : 'Ha, tiklash'}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold text-ink-muted hover:bg-white/[0.06] hover:text-ink"
      >
        Bekor
      </button>
    </span>
  )
}

/* ==========================================================================
   Tabs that load their own data
   ========================================================================== */

function useAdminLoad<T>(
  load: () => Promise<T>,
  deps: unknown[],
  onUnauthorized: () => void,
): { data: T | null; error: string | null; retry: () => void } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    load()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((thrown: unknown) => {
        if (cancelled) return
        if (thrown instanceof ApiError && thrown.status === 401) {
          onUnauthorized()
          return
        }
        setError(thrown instanceof ApiError ? thrown.message : 'Maʼlumotni yuklab boʻlmadi')
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt, onUnauthorized])

  const retry = useCallback(() => {
    setError(null)
    setAttempt((value) => value + 1)
  }, [])
  return { data, error, retry }
}

function LoadingError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <EmptyState
      title="Maʼlumotni yuklab boʻlmadi"
      description={error}
      action={
        <Button variant="primary" onClick={onRetry}>
          Qayta urinish
        </Button>
      }
    />
  )
}

function OverviewTab({ version, onUnauthorized }: { version: number; onUnauthorized: () => void }) {
  const { data, error, retry } = useAdminLoad<OverviewData>(() => api.admin.overview(), [version], onUnauthorized)
  if (error !== null) return <LoadingError error={error} onRetry={retry} />
  if (data === null) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
      </div>
    )
  }
  return <AdminOverview data={data} />
}

function ScheduleTab({
  version,
  onUnauthorized,
  onChanged,
}: {
  version: number
  onUnauthorized: () => void
  onChanged: () => void
}) {
  const { data, error, retry } = useAdminLoad<AdminProgrammeData>(
    () => api.admin.programme(),
    [version],
    onUnauthorized,
  )
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  if (error !== null) return <LoadingError error={error} onRetry={retry} />
  if (data === null) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <div className="h-20 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        <div className="h-80 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
      </div>
    )
  }

  const today = localDayOf(data.now)
  const day = selectedDay !== null && data.days.includes(selectedDay) ? selectedDay : today
  return (
    <AdminSchedule
      data={data}
      selectedDay={day}
      onSelectDay={setSelectedDay}
      onChanged={onChanged}
    />
  )
}

function FilmsTab({
  version,
  onUnauthorized,
  onChanged,
}: {
  version: number
  onUnauthorized: () => void
  onChanged: () => void
}) {
  const { data, error, retry } = useAdminLoad<AdminProgrammeData>(
    () => api.admin.programme(),
    [version],
    onUnauthorized,
  )
  if (error !== null) return <LoadingError error={error} onRetry={retry} />
  if (data === null) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        ))}
      </div>
    )
  }
  return (
    <AdminFilms films={data.films} onChanged={onChanged} />
  )
}
