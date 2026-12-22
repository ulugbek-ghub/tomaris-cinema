import { isEveningShow } from '@/domain/pricing'
import type { Film, ProgrammeSession } from '@/domain/types'
import { AgeBadge } from '@/components/ui/age-badge'
import { Poster } from '@/components/ui/poster'
import { ShowtimePill } from './showtime-pill'

function durationLabel(minutes: number | undefined): string | null {
  if (minutes === undefined) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours === 0 ? `${rest} daq` : rest === 0 ? `${hours} soat` : `${hours} soat ${rest} daq`
}

/**
 * A film on today's afisha: poster, facts, and the sessions that can be
 * booked. Only the session pills are interactive.
 */
export function MovieCard({
  film,
  sessions,
  onSelectShowtime,
}: {
  film: Film
  sessions: ProgrammeSession[]
  onSelectShowtime: (session: ProgrammeSession) => void
}) {
  const duration = durationLabel(film.durationMin)
  const hasEvening = sessions.some((session) => isEveningShow(session.time) && session.bookable !== false)
  const hasCredits = film.director !== undefined || (film.cast !== undefined && film.cast.length > 0)

  return (
    <article
      data-movie-card={film.id}
      className="glass glass-edge glass-grain relative flex flex-col overflow-hidden rounded-[var(--radius-card)]"
    >
      <div className="flex gap-3.5 p-3.5">
        <Poster film={film} className="aspect-[2/3] w-[4.5rem] rounded-xl ring-1 ring-white/10 sm:w-20" />

        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="font-display text-base leading-tight font-semibold tracking-tight text-pretty break-words text-ink">
            {film.title}
          </h3>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            <span>{film.genres.join(' · ')}</span>
            {duration !== null ? (
              <>
                <span aria-hidden="true" className="text-ink-faint">
                  /
                </span>
                <span className="tabular">{duration}</span>
              </>
            ) : null}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <AgeBadge rating={film.ageRating} />
            {film.minGroupSize > 1 ? (
              <span className="rounded-full border border-beam-500/25 bg-beam-500/8 px-2 py-1 font-mono text-[11px] leading-none font-semibold text-beam-200">
                {film.minGroupSize}+ kishi
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {hasCredits ? (
        <dl className="flex flex-col gap-1 px-3.5 pb-3 text-[11px] leading-snug">
          {film.director !== undefined ? (
            <div className="flex gap-2.5">
              <dt className="w-16 shrink-0 text-[10px] font-semibold tracking-[0.08em] text-ink-faint uppercase">
                Rejissyor
              </dt>
              <dd className="min-w-0 flex-1 text-pretty break-words text-ink-muted">{film.director}</dd>
            </div>
          ) : null}
          {film.cast !== undefined && film.cast.length > 0 ? (
            <div className="flex gap-2.5">
              <dt className="w-16 shrink-0 text-[10px] font-semibold tracking-[0.08em] text-ink-faint uppercase">
                Rollarda
              </dt>
              <dd className="min-w-0 flex-1 text-pretty break-words text-ink-muted">{film.cast.join(' · ')}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <div className="mt-auto border-t border-white/[0.07] p-3">
        <div className="flex flex-wrap gap-2">
          {sessions.map((session) => (
            <ShowtimePill key={session.id} session={session} onSelect={() => onSelectShowtime(session)} />
          ))}
        </div>

        {hasEvening ? (
          <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-none text-ink-faint">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-beam-500" />
            Kechki seanslarda (18:00 dan) 3–7 yosh uchun toʻliq narx
          </p>
        ) : null}
      </div>
    </article>
  )
}
