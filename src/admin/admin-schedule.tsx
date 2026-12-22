import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { dayOfMonth, formatUzs, formatUzsAmount, monthShort, weekdayShort } from '@/domain/format'
import type { AdminProgrammeData, FieldIssue } from '@/lib/api'
import { api, ApiError } from '@/lib/api'
import { dayMonthWeekday, dayStatus } from '@/lib/dates'
import type { Film, ProgrammeSession, ShowtimeFormat } from '@/domain/types'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ADMIN_INPUT, AdminField, AdminSelect, ConfirmButton } from './admin-ui'

const FORMATS: ShowtimeFormat[] = ['2D', '3D', 'IMAX']

interface EditorState {
  mode: 'add' | 'edit'
  session?: ProgrammeSession
}

export function AdminSchedule({
  data,
  selectedDay,
  onSelectDay,
  onChanged,
}: {
  data: AdminProgrammeData
  selectedDay: string
  onSelectDay: (date: string) => void
  onChanged: () => void
}) {
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const activeFilms = useMemo(() => data.films.filter((film) => film.active !== false), [data.films])
  const filmById = useMemo(() => new Map(data.films.map((film) => [film.id, film])), [data.films])
  const daySessions = useMemo(
    () =>
      data.sessions
        .filter((session) => session.date === selectedDay)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [data.sessions, selectedDay],
  )
  const countByDate = useMemo(() => {
    const counts = new Map<string, number>()
    for (const session of data.sessions) counts.set(session.date, (counts.get(session.date) ?? 0) + 1)
    return counts
  }, [data.sessions])

  const remove = async (session: ProgrammeSession) => {
    setDeletingId(session.id)
    try {
      await api.admin.deleteSession(session.id)
      toast.success('Seans oʻchirildi', { description: `${session.time} · ${filmById.get(session.movieId)?.title ?? ''}` })
      onChanged()
    } catch (thrown) {
      toast.error('Oʻchirib boʻlmadi', {
        description: thrown instanceof ApiError ? thrown.message : 'Qayta urinib koʻring',
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Week strip: pick a day, see at a glance how busy it is. */}
      <div role="radiogroup" aria-label="Hafta kuni" className="scroll-slim flex gap-1.5 overflow-x-auto pb-1 sm:gap-2">
        {data.days.map((iso) => {
          const selected = iso === selectedDay
          const status = dayStatus(iso, data.today)
          const count = countByDate.get(iso) ?? 0
          return (
            <button
              key={iso}
              type="button"
              role="radio"
              aria-checked={selected}
              data-admin-day={iso}
              onClick={() => onSelectDay(iso)}
              className={`flex min-w-[3.7rem] flex-1 shrink-0 flex-col items-center gap-0.5 rounded-xl border px-1 py-2 transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${
                selected
                  ? 'border-beam-300/70 bg-beam-500 text-abyss'
                  : 'border-white/10 bg-white/[0.03] text-ink-muted hover:border-white/20 hover:bg-white/[0.06] hover:text-ink'
              }`}
            >
              <span className={`text-[10px] leading-none font-medium ${selected ? 'text-abyss/70' : ''}`}>
                {weekdayShort(iso)}
              </span>
              <span className="font-mono text-base leading-none font-bold tabular">{dayOfMonth(iso)}</span>
              <span
                className={`hidden text-[9px] leading-none sm:block ${selected ? 'text-abyss/65' : 'text-ink-faint'}`}
              >
                {monthShort(iso)}
              </span>
              <span
                className={`mt-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold tabular ${
                  selected
                    ? 'bg-abyss/15 text-abyss'
                    : count > 0
                      ? 'bg-beam-500/12 text-beam-200'
                      : 'bg-white/[0.04] text-ink-faint'
                }`}
              >
                {count}
              </span>
              {status === 'today' && !selected ? (
                <span className="text-[9px] leading-none font-semibold text-beam-300">Bugun</span>
              ) : (
                <span aria-hidden="true" className="text-[9px] leading-none text-transparent">
                  ·
                </span>
              )}
            </button>
          )
        })}
      </div>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-sm font-semibold tracking-tight text-ink">
              {dayMonthWeekday(selectedDay)}
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              {daySessions.length} ta seans · zal sigʻimi {data.seatsInHall} oʻrin
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setEditor({ mode: 'add' })}
            disabled={activeFilms.length === 0}
          >
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" aria-hidden="true">
              <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Seans qoʻshish
          </Button>
        </header>

        {activeFilms.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-faint sm:px-5">
            Avval «Filmlar» boʻlimida film qoʻshing, keyin seans yaratishingiz mumkin.
          </p>
        ) : daySessions.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              compact
              title="Bu kunda seans yoʻq"
              description="«Seans qoʻshish» tugmasi orqali film, vaqt va narxni kiriting."
              action={
                <Button variant="primary" size="sm" onClick={() => setEditor({ mode: 'add' })}>
                  Seans qoʻshish
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {daySessions.map((session) => {
              const film = filmById.get(session.movieId)
              const count = data.counts[session.id] ?? { seatsSold: 0, revenueUzs: 0, holds: 0 }
              const inactive = film === undefined || film.active === false
              return (
                <li
                  key={session.id}
                  data-admin-session={session.id}
                  className={`grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[4.5rem_minmax(0,1fr)_8.5rem_9rem_auto] sm:items-center sm:gap-x-4 sm:px-5 ${
                    inactive ? 'opacity-55' : ''
                  }`}
                >
                  <span className="font-mono text-base leading-tight font-bold text-beam-200 tabular">
                    {session.time}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-semibold text-pretty break-words text-ink">
                      {film?.title ?? session.movieId}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      {film?.genres.join(' · ')}
                      {film !== undefined ? ` · ${film.durationMin} daq` : ''}
                      {film?.ageRating !== undefined ? ` · ${film.ageRating}` : ''}
                      {inactive ? ' · faol emas' : ''}
                    </p>
                    <p className="mt-1 font-mono text-xs text-ink-muted tabular sm:hidden">
                      {session.format} · {session.hall}-zal · {formatUzs(session.priceUzs)}
                    </p>
                  </div>

                  <div className="col-start-2 flex flex-wrap items-center gap-1.5 sm:col-start-auto sm:flex-col sm:items-start sm:gap-1">
                    <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] leading-4 font-semibold text-ink-muted">
                      {session.format}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] leading-4 font-semibold text-ink-muted">
                      {session.hall}-zal
                    </span>
                    <span className="hidden font-mono text-xs font-semibold text-ink tabular sm:block">
                      {formatUzs(session.priceUzs)}
                    </span>
                  </div>

                  <div className="col-start-2 text-[11px] leading-snug text-ink-muted tabular sm:col-start-auto">
                    <p className="font-semibold text-ink">
                      {count.seatsSold} / {data.seatsInHall} bilet
                    </p>
                    <p className="mt-0.5 text-ink-faint">
                      {formatUzsAmount(count.revenueUzs)} soʻm
                      {count.holds > 0 ? ` · ${count.holds} ushlangan` : ''}
                    </p>
                  </div>

                  <div className="col-start-2 flex items-center gap-1.5 sm:col-start-auto sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setEditor({ mode: 'edit', session })}
                      className="inline-flex h-8 items-center rounded-full border border-white/10 px-3 text-xs font-semibold text-ink-muted transition-colors hover:border-beam-500/40 hover:bg-beam-500/10 hover:text-beam-100"
                    >
                      Tahrirlash
                    </button>
                    <ConfirmButton
                      label="Oʻchirish"
                      confirmLabel="Ha, oʻchirish"
                      busy={deletingId === session.id}
                      onConfirm={() => void remove(session)}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {editor !== null ? (
        <SessionEditor
          open
          key={editor.session?.id ?? `add-${selectedDay}`}
          mode={editor.mode}
          session={editor.session}
          films={activeFilms}
          allFilms={data.films}
          defaultDate={selectedDay}
          today={data.today}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null)
            onChanged()
          }}
        />
      ) : null}
    </div>
  )
}

function SessionEditor({
  open,
  mode,
  session,
  films,
  allFilms,
  defaultDate,
  today,
  onClose,
  onSaved,
}: {
  open: boolean
  mode: 'add' | 'edit'
  session?: ProgrammeSession | undefined
  films: Film[]
  allFilms: Film[]
  defaultDate: string
  today: string
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = mode === 'edit' && session !== undefined
  const [movieId, setMovieId] = useState(session?.movieId ?? films[0]?.id ?? '')
  const [date, setDate] = useState(session?.date ?? defaultDate)
  const [time, setTime] = useState(session?.time ?? '10:00')
  const [priceUzs, setPriceUzs] = useState(String(session?.priceUzs ?? 50000))
  const [format, setFormat] = useState<ShowtimeFormat>(session?.format ?? '2D')
  const [hall, setHall] = useState(session?.hall ?? '1')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Editing keeps the film fixed on the server, so a deactivated film still resolves its title.
  const currentFilm = allFilms.find((film) => film.id === movieId)
  const selectedFilm = isEdit ? currentFilm : films.find((film) => film.id === movieId)

  const clearError = (field: string) => {
    setErrors((prev) => {
      if (prev[field] === undefined) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    if (formError !== null) setFormError(null)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setErrors({})
    setFormError(null)

    const price = Number(priceUzs.replace(/\s/g, ''))
    try {
      if (isEdit) {
        await api.admin.updateSession(session.id, { time: time.trim(), priceUzs: price, format, hall: hall.trim() })
        toast.success('Seans yangilandi', { description: `${filmTitle(currentFilm)} · ${time}` })
      } else {
        await api.admin.addSession({ movieId, date, time: time.trim(), priceUzs: price, format, hall: hall.trim() })
        toast.success('Seans qoʻshildi', { description: `${filmTitle(selectedFilm)} · ${time}` })
      }
      onSaved()
    } catch (thrown) {
      if (thrown instanceof ApiError) {
        if (thrown.issues !== undefined) {
          setErrors(firstIssueByField(thrown.issues))
          setFormError('Kiritilgan maʼlumotlarda xatolik bor. Maydonlarni tekshiring.')
        } else {
          setFormError(thrown.message)
        }
      } else {
        setFormError('Saqlab boʻlmadi. Qayta urinib koʻring.')
      }
    } finally {
      setSaving(false)
    }
  }

  const maxDate = addDays(today, 30)

  return (
    <BottomSheet open={open} onClose={onClose} title={isEdit ? 'Seansni tahrirlash' : 'Yangi seans'} size="lg">
      <form onSubmit={submit} noValidate className="flex flex-col">
        {isEdit ? (
          <div className="mb-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
            <p className="font-display text-sm font-semibold text-ink">{filmTitle(currentFilm)}</p>
            <p className="mt-1 text-xs text-ink-muted">{dayMonthWeekday(date)}</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">
              Film va sanani oʻzgartirish uchun seansni oʻchirib, yangisini qoʻshing.
            </p>
          </div>
        ) : (
          <div className="grid gap-x-3 sm:grid-cols-2">
            <AdminField label="Film" error={errors.movieId}>
              {(props) => (
                <AdminSelect
                  {...props}
                  value={movieId}
                  onChange={(event) => {
                    setMovieId(event.target.value)
                    clearError('movieId')
                  }}
                >
                  {films.map((film) => (
                    <option key={film.id} value={film.id}>
                      {film.title}
                    </option>
                  ))}
                </AdminSelect>
              )}
            </AdminField>
            <AdminField label="Sana" error={errors.date}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={date}
                  min={today}
                  max={maxDate}
                  onChange={(event) => {
                    setDate(event.target.value)
                    clearError('date')
                  }}
                  className={ADMIN_INPUT}
                />
              )}
            </AdminField>
          </div>
        )}

        <div className="grid gap-x-3 sm:grid-cols-3">
          <AdminField label="Boshlanish vaqti" error={errors.time}>
            {(props) => (
              <input
                {...props}
                type="time"
                value={time}
                onChange={(event) => {
                  setTime(event.target.value)
                  clearError('time')
                }}
                className={`${ADMIN_INPUT} font-mono tabular`}
              />
            )}
          </AdminField>
          <AdminField label="Narx (soʻm)" error={errors.priceUzs} hint="8+ va kechki seanslar uchun toʻliq narx">
            {(props) => (
              <input
                {...props}
                type="number"
                inputMode="numeric"
                min={0}
                max={1_000_000}
                step={1000}
                value={priceUzs}
                onChange={(event) => {
                  setPriceUzs(event.target.value)
                  clearError('priceUzs')
                }}
                className={`${ADMIN_INPUT} font-mono tabular`}
              />
            )}
          </AdminField>
          <AdminField label="Zal" error={errors.hall}>
            {(props) => (
              <input
                {...props}
                value={hall}
                onChange={(event) => {
                  setHall(event.target.value)
                  clearError('hall')
                }}
                placeholder="1"
                maxLength={6}
                className={`${ADMIN_INPUT} font-mono`}
              />
            )}
          </AdminField>
        </div>

        <AdminField label="Format" error={errors.format}>
          {(props) => (
            <AdminSelect
              {...props}
              value={format}
              onChange={(event) => {
                setFormat(event.target.value as ShowtimeFormat)
                clearError('format')
              }}
            >
              {FORMATS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </AdminSelect>
          )}
        </AdminField>

        {selectedFilm !== undefined && !isEdit ? (
          <p className="mb-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-faint">
            {selectedFilm.title} — {selectedFilm.genres.join(' · ')} · {selectedFilm.durationMin} daq ·{' '}
            {selectedFilm.ageRating}. Tugash vaqti:{' '}
            <span className="font-mono font-semibold text-ink-muted tabular">
              {finishTime(time, selectedFilm.durationMin ?? 120)}
            </span>
            . Bir xil film bir vaqtda yoki bir zalda ustma-ust tushadigan seans qoʻshib boʻlmaydi.
          </p>
        ) : null}

        {formError !== null ? (
          <p
            role="alert"
            className="mb-3 rounded-xl border border-destructive/30 bg-destructive/[0.08] px-3.5 py-2.5 text-[13px] leading-relaxed text-destructive"
          >
            {formError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="quiet" size="lg" onClick={onClose} disabled={saving}>
            Bekor qilish
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={saving}>
            {saving ? 'Saqlanmoqda…' : isEdit ? 'Saqlash' : 'Seans qoʻshish'}
          </Button>
        </div>
      </form>
    </BottomSheet>
  )
}

function filmTitle(film: Film | undefined): string {
  return film?.title ?? 'Film'
}

function firstIssueByField(issues: FieldIssue[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of issues) if (out[issue.field] === undefined) out[issue.field] = issue.message
  return out
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function finishTime(start: string, durationMin: number): string {
  const [h = '0', m = '0'] = start.split(':')
  const total = Number(h) * 60 + Number(m) + durationMin
  const minutes = total % (24 * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
