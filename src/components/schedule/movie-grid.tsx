import { useMemo } from 'react'

import { longDate } from '@/domain/format'
import { dayMonthWeekday, localDayOf } from '@/lib/dates'
import { useBookingStore } from '@/stores/booking-store'
import { useProgrammeStore } from '@/stores/programme-store'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { MovieCard } from './movie-card'

/**
 * The schedule: one day's films, in the order they start.
 */
export function ScheduleView() {
  const data = useProgrammeStore((state) => state.data)
  const selectedDate = useBookingStore((state) => state.selectedDate)
  const selectDate = useBookingStore((state) => state.selectDate)
  const openSession = useBookingStore((state) => state.openSession)

  const date = selectedDate ?? data?.days[0] ?? null

  const { cards, sessionCount } = useMemo(() => {
    if (data === null || date === null) return { cards: [], sessionCount: 0 }
    const films = new Map(data.films.map((film) => [film.id, film]))
    const byFilm = new Map<string, typeof data.sessions>()
    for (const session of data.sessions) {
      if (session.date !== date || !films.has(session.movieId)) continue
      const list = byFilm.get(session.movieId) ?? []
      list.push(session)
      byFilm.set(session.movieId, list)
    }
    const built = [...byFilm.entries()]
      .map(([filmId, sessions]) => ({
        film: films.get(filmId)!,
        sessions: [...sessions].sort((a, b) => a.time.localeCompare(b.time)),
      }))
      .sort((a, b) => (a.sessions[0]?.time ?? '').localeCompare(b.sessions[0]?.time ?? ''))
    return { cards: built, sessionCount: built.reduce((total, card) => total + card.sessions.length, 0) }
  }, [data, date])

  if (data === null || date === null) return null

  const today = localDayOf(data.now)
  const isToday = date === today

  // Where to send someone when this day is empty: the next day that has sessions.
  const nextDay = data.days.find(
    (iso) => iso > date && data.sessions.some((session) => session.date === iso && session.bookable !== false),
  )

  return (
    <section aria-labelledby="schedule-title" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pt-6 pb-5 sm:pt-10 sm:pb-7">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-beam-300/80 uppercase">
            Afisha · {longDate(date)}
          </p>
          <h1
            id="schedule-title"
            className="mt-2 font-display text-2xl leading-[1.05] font-semibold tracking-tight text-balance text-ink sm:text-3xl lg:text-4xl"
          >
            {isToday ? 'Bugungi seanslar' : dayMonthWeekday(date)}
          </h1>
        </div>

        {cards.length > 0 ? (
          <p className="font-mono text-xs text-ink-faint tabular">
            {cards.length} film · {sessionCount} sessiya
          </p>
        ) : null}
      </header>

      {cards.length > 0 ? (
        <div className="grid grid-cols-1 gap-3.5 pb-24 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:pb-16">
          {cards.map(({ film, sessions }) => (
            <MovieCard
              key={film.id}
              film={film}
              sessions={sessions}
              onSelectShowtime={(session) => openSession(session.id)}
            />
          ))}
        </div>
      ) : (
        <div className="pb-24 lg:pb-16">
          <EmptyState
            title="Bu kunda seanslar yoʻq"
            description={
              nextDay !== undefined
                ? "Boshqa kunga oʻtib, boʻsh sessiyalarni koʻring."
                : 'Hozircha repertuarda seanslar eʼlon qilinmagan. Iltimos, keyinroq qayta tekshiring.'
            }
            action={
              nextDay !== undefined ? (
                <Button variant="primary" onClick={() => selectDate(nextDay)}>
                  Keyingi seanslar
                </Button>
              ) : undefined
            }
          />
        </div>
      )}
    </section>
  )
}
