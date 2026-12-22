import { formatUzs, formatUzsAmount, weekdayShort } from '@/domain/format'
import type { AdminOverview as OverviewData } from '@/lib/api'
import { dayMonth, localDayOf } from '@/lib/dates'
import { Panel, StatusPill } from './admin-ui'

function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string
  value: string
  hint: string
  tone?: 'default' | 'beam'
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
      <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-faint uppercase">{label}</p>
      <p
        className={`mt-2 font-display text-xl leading-none font-bold tracking-tight tabular sm:text-2xl ${
          tone === 'beam' ? 'text-beam-200' : 'text-ink'
        }`}
      >
        {value}
      </p>
      <p className="mt-2 text-[11px] leading-snug text-ink-muted">{hint}</p>
    </div>
  )
}

/** Daily revenue bars for the rolling week. Pure CSS, real numbers, no chart library. */
function RevenueBars({ series, today }: { series: OverviewData['series']; today: string }) {
  const max = Math.max(1, ...series.map((day) => day.revenueUzs))
  return (
    <div data-revenue-bars className="flex items-end gap-2 px-4 pt-5 pb-4 sm:gap-3 sm:px-5">
      {series.map((day) => {
        const height = day.revenueUzs > 0 ? Math.max(6, Math.round((day.revenueUzs / max) * 100)) : 2
        return (
          <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span className="font-mono text-[10px] leading-none text-ink-faint tabular">
              {day.revenueUzs > 0 ? formatUzsAmount(day.revenueUzs) : '—'}
            </span>
            <div className="flex h-28 w-full items-end justify-center sm:h-36">
              <div
                title={`${day.date}: ${day.tickets} bilet, ${formatUzs(day.revenueUzs)}`}
                className={`w-full max-w-12 rounded-t-lg transition-[height] duration-500 ${
                  day.date === today
                    ? 'bg-gradient-to-t from-beam-600 to-beam-300'
                    : 'bg-gradient-to-t from-beam-600/45 to-beam-400/70'
                }`}
                style={{ height: `${height}%` }}
              />
            </div>
            <div className="flex flex-col items-center gap-0.5 text-center">
              <span
                className={`text-[11px] leading-none font-semibold ${
                  day.date === today ? 'text-beam-200' : 'text-ink-muted'
                }`}
              >
                {weekdayShort(day.date)}
              </span>
              <span className="font-mono text-[10px] leading-none text-ink-faint tabular">
                {Number(day.date.slice(8, 10))}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function AdminOverview({ data }: { data: OverviewData }) {
  const { stats } = data
  const today = localDayOf(data.now)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Bugungi tushum"
          value={formatUzs(stats.today.revenueUzs)}
          hint={`${stats.today.tickets} bilet · ${stats.today.bookings} ta toʻlangan bandlash`}
          tone="beam"
        />
        <StatCard
          label="7 kunlik tushum"
          value={formatUzs(stats.week.revenueUzs)}
          hint={`${stats.week.tickets} bilet · ${stats.week.bookings} ta bandlash`}
        />
        <StatCard
          label="Faol bandlashlar"
          value={String(stats.activeHolds)}
          hint="Toʻlovi kutilayotgan, hozir ushlab turilgan oʻrinlar"
        />
        <StatCard
          label="Seanslar"
          value={`${stats.sessionsToday} bugun`}
          hint={`${stats.upcomingSessions} ta kelgusi seans rejalashtirilgan`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="Kunlik tushum (7 kun)">
          <RevenueBars series={data.series} today={today} />
          <p className="border-t border-white/[0.06] px-4 py-2.5 text-[11px] text-ink-faint sm:px-5">
            Faqat toʻlangan biletlar hisobga olinadi. Umumiy tushum:{' '}
            <span className="font-mono font-semibold text-ink-muted tabular">
              {formatUzs(stats.lifetime.revenueUzs)}
            </span>{' '}
            ({stats.lifetime.tickets} bilet)
          </p>
        </Panel>

        <Panel title="Soʻnggi bandlashlar">
          {data.recent.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-faint sm:px-5">
              Hozircha bandlashlar yoʻq. Birinchi chipta sotilganda shu yerda koʻrinadi.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {data.recent.map((booking) => (
                <li key={booking.reference} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono text-xs font-bold text-beam-200">{booking.reference}</span>
                      <span className="truncate text-xs font-semibold text-ink">{booking.customerName}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {booking.filmTitle} · {dayMonth(booking.date)} {booking.time} · {booking.seats.join(', ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-xs font-semibold text-ink tabular">
                      {formatUzsAmount(booking.totalUzs)} soʻm
                    </span>
                    <StatusPill status={booking.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Bugungi seanslar">
        {data.sessionsToday.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-faint sm:px-5">
            Bugun uchun seans yoʻq. «Repertuar» boʻlimida qoʻshishingiz mumkin.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {data.sessionsToday.map((session) => (
              <li
                key={session.id}
                className={`grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_5rem_6rem_7rem] sm:px-5 ${
                  session.ended ? 'opacity-55' : ''
                }`}
              >
                <span className="font-mono text-sm font-bold text-ink tabular">{session.time}</span>
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-medium text-pretty text-ink">{session.filmTitle}</p>
                  <p className="mt-0.5 text-[11px] text-ink-faint sm:hidden">
                    {session.format} · {session.hall}-zal · {formatUzs(session.priceUzs)}
                  </p>
                </div>
                <span className="hidden font-mono text-xs text-ink-muted sm:block">
                  {session.format} · {session.hall}-zal
                </span>
                <span className="hidden font-mono text-xs text-ink-muted tabular sm:block">
                  {formatUzsAmount(session.priceUzs)} soʻm
                </span>
                <div className="text-right">
                  <p className="font-mono text-xs font-semibold text-ink tabular">
                    {session.seatsSold} / {data.seatsInHall} bilet
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-faint">
                    {session.ended ? 'tugagan' : `${formatUzsAmount(session.revenueUzs)} soʻm`}
                    {session.holds > 0 ? ` · ${session.holds} ushlangan` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
