import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { AGE_RATINGS, type AgeRating, type Film } from '@/domain/types'
import type { FilmInput, FieldIssue } from '@/lib/api'
import { api, ApiError } from '@/lib/api'
import { AgeBadge } from '@/components/ui/age-badge'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Poster } from '@/components/ui/poster'
import { ADMIN_INPUT, AdminField, AdminSelect, ConfirmButton } from './admin-ui'

interface EditorState {
  mode: 'add' | 'edit'
  film?: Film
}

const DEFAULT_COLORS = [
  ['#7a1220', '#12060a'],
  ['#1b3a5c', '#08111c'],
  ['#8a5a12', '#1c1206'],
  ['#3d2a6b', '#0d0818'],
] as const

export function AdminFilms({ films, onChanged }: { films: Film[]; onChanged: () => void }) {
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const active = films.filter((film) => film.active !== false)
  const inactive = films.filter((film) => film.active === false)

  const remove = async (film: Film) => {
    setDeletingId(film.id)
    try {
      await api.admin.deleteFilm(film.id)
      toast.success('Film arxivlandi', { description: film.title })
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
      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-sm font-semibold tracking-tight text-ink">Filmlar</h2>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              {active.length} ta faol film{inactive.length > 0 ? ` · ${inactive.length} ta arxivlangan` : ''}
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => setEditor({ mode: 'add' })}>
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" aria-hidden="true">
              <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Film qoʻshish
          </Button>
        </header>

        <ul className="divide-y divide-white/[0.06]">
          {[...active, ...inactive].map((film) => {
            const archived = film.active === false
            return (
              <li
                key={film.id}
                data-admin-film={film.id}
                className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5 ${
                  archived ? 'opacity-55' : ''
                }`}
              >
                <Poster film={film} className="aspect-[2/3] w-10 rounded-lg ring-1 ring-white/10" />

                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-sm leading-snug font-semibold text-pretty break-words text-ink">
                    {film.title}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
                    <AgeBadge rating={film.ageRating} />
                    <span>{film.genres.join(' · ')}</span>
                    <span className="font-mono tabular">{film.durationMin} daq</span>
                    <span className="text-ink-faint">yosh guruhi: har bir oʻrin uchun</span>
                    {film.minGroupSize > 1 ? (
                      <span className="font-mono font-semibold text-beam-200">{film.minGroupSize}+ kishi</span>
                    ) : null}
                    {archived ? <span className="text-destructive">arxivlangan</span> : null}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditor({ mode: 'edit', film })}
                    className="inline-flex h-8 items-center rounded-full border border-white/10 px-3 text-xs font-semibold text-ink-muted transition-colors hover:border-beam-500/40 hover:bg-beam-500/10 hover:text-beam-100"
                  >
                    Tahrirlash
                  </button>
                  {archived ? null : (
                    <ConfirmButton
                      label="Arxivlash"
                      confirmLabel="Ha, arxivlash"
                      busy={deletingId === film.id}
                      onConfirm={() => void remove(film)}
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {editor !== null ? (
        <FilmEditor
          open
          key={editor.film?.id ?? 'add'}
          mode={editor.mode}
          film={editor.film}
          nextColors={DEFAULT_COLORS[films.length % DEFAULT_COLORS.length] ?? DEFAULT_COLORS[0]}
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

function FilmEditor({
  open,
  mode,
  film,
  nextColors,
  onClose,
  onSaved,
}: {
  open: boolean
  mode: 'add' | 'edit'
  film?: Film | undefined
  nextColors: readonly [string, string]
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = mode === 'edit' && film !== undefined
  const [title, setTitle] = useState(film?.title ?? '')
  const [genres, setGenres] = useState(film?.genres.join(', ') ?? '')
  const [ageRating, setAgeRating] = useState<AgeRating>(film?.ageRating ?? '12+')
  const [durationMin, setDurationMin] = useState(String(film?.durationMin ?? 100))
  const [posterFrom, setPosterFrom] = useState(film?.posterFrom ?? nextColors[0])
  const [posterTo, setPosterTo] = useState(film?.posterTo ?? nextColors[1])
  const [posterUrl, setPosterUrl] = useState(film?.posterUrl ?? '')
  const [minGroupSize, setMinGroupSize] = useState(String(film?.minGroupSize ?? 1))
  const [director, setDirector] = useState(film?.director ?? '')
  const [cast, setCast] = useState(film?.cast?.join(', ') ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setErrors({})
    setFormError(null)

    const payload: FilmInput = {
      title: title.trim(),
      genres: genres.split(',').map((g) => g.trim()).filter(Boolean),
      ageRating,
      durationMin: Number(durationMin),
      posterFrom,
      posterTo,
      ...(posterUrl.trim().length > 0 ? { posterUrl: posterUrl.trim() } : {}),
      minGroupSize: Number(minGroupSize),
      ...(director.trim().length > 0 ? { director: director.trim() } : {}),
      ...(cast.trim().length > 0 ? { cast: cast.split(',').map((c) => c.trim()).filter(Boolean) } : {}),
    }

    try {
      if (isEdit) {
        await api.admin.updateFilm(film.id, {
          title: payload.title,
          genres: payload.genres,
          ageRating: payload.ageRating,
          durationMin: payload.durationMin,
          posterFrom: payload.posterFrom,
          posterTo: payload.posterTo,
          posterUrl: posterUrl.trim(),
          director: director.trim(),
          ...(payload.cast !== undefined ? { cast: payload.cast } : { cast: [] }),
        })
        toast.success('Film yangilandi', { description: payload.title })
      } else {
        await api.admin.addFilm(payload)
        toast.success('Film qoʻshildi', { description: payload.title })
      }
      onSaved()
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.issues !== undefined) {
        setErrors(firstIssueByField(thrown.issues))
        setFormError('Kiritilgan maʼlumotlarda xatolik bor. Maydonlarni tekshiring.')
      } else {
        setFormError(thrown instanceof ApiError ? thrown.message : 'Saqlab boʻlmadi. Qayta urinib koʻring.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={isEdit ? 'Filmni tahrirlash' : 'Yangi film'} size="lg">
      <form onSubmit={submit} noValidate className="flex flex-col">
        <AdminField label="Nomi" error={errors.title}>
          {(props) => (
            <input
              {...props}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Masalan: Yangi film"
              maxLength={120}
              className={ADMIN_INPUT}
            />
          )}
        </AdminField>

        <div className="grid gap-x-3 sm:grid-cols-2">
          <AdminField label="Janrlar" error={errors.genres} hint="Vergul bilan: Komediya, Boʻyevik">
            {(props) => (
              <input
                {...props}
                value={genres}
                onChange={(event) => setGenres(event.target.value)}
                placeholder="Komediya, Drama"
                className={ADMIN_INPUT}
              />
            )}
          </AdminField>
          <AdminField label="Yosh chegarasi" error={errors.ageRating}>
            {(props) => (
              <AdminSelect
                {...props}
                value={ageRating}
                onChange={(event) => setAgeRating(event.target.value as AgeRating)}
              >
                {AGE_RATINGS.map((rating) => (
                  <option key={rating} value={rating}>
                    {rating}
                  </option>
                ))}
              </AdminSelect>
            )}
          </AdminField>
        </div>

        <div className="grid gap-x-3 sm:grid-cols-3">
          <AdminField label="Davomiylik (daq)" error={errors.durationMin}>
            {(props) => (
              <input
                {...props}
                type="number"
                inputMode="numeric"
                min={20}
                max={360}
                value={durationMin}
                onChange={(event) => setDurationMin(event.target.value)}
                className={`${ADMIN_INPUT} font-mono tabular`}
              />
            )}
          </AdminField>
          <AdminField label="Poster rangi (bosh)" error={errors.posterFrom}>
            {(props) => (
              <div className="flex items-center gap-2">
                <input
                  {...props}
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(posterFrom) ? posterFrom : '#7a1220'}
                  onChange={(event) => setPosterFrom(event.target.value)}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] p-1"
                />
                <input
                  aria-label="Bosh rang kodi"
                  value={posterFrom}
                  onChange={(event) => setPosterFrom(event.target.value)}
                  className={`${ADMIN_INPUT} font-mono`}
                />
              </div>
            )}
          </AdminField>
          <AdminField label="Poster rangi (oxir)" error={errors.posterTo}>
            {(props) => (
              <div className="flex items-center gap-2">
                <input
                  {...props}
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(posterTo) ? posterTo : '#12060a'}
                  onChange={(event) => setPosterTo(event.target.value)}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] p-1"
                />
                <input
                  aria-label="Oxirgi rang kodi"
                  value={posterTo}
                  onChange={(event) => setPosterTo(event.target.value)}
                  className={`${ADMIN_INPUT} font-mono`}
                />
              </div>
            )}
          </AdminField>
        </div>

        <div className="grid gap-x-3 sm:grid-cols-2">
          <AdminField
            label="Minimal guruh (ixtiyoriy)"
            error={errors.minGroupSize}
            hint="1 — cheklovsiz. Guruh seansi uchun kamida nechta bilet kerakligi"
          >
            {(props) => (
              <input
                {...props}
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                value={minGroupSize}
                onChange={(event) => setMinGroupSize(event.target.value)}
                disabled={isEdit}
                className={`${ADMIN_INPUT} font-mono tabular`}
              />
            )}
          </AdminField>
          <AdminField label="Rejissyor (ixtiyoriy)" error={errors.director}>
            {(props) => (
              <input
                {...props}
                value={director}
                onChange={(event) => setDirector(event.target.value)}
                placeholder="Ism-familiya"
                className={ADMIN_INPUT}
              />
            )}
          </AdminField>
        </div>

        <AdminField label="Rollarda (ixtiyoriy)" error={errors.cast} hint="Vergul bilan 3 ta ism yoki boʻsh qoldiring">
          {(props) => (
            <input
              {...props}
              value={cast}
              onChange={(event) => setCast(event.target.value)}
              placeholder="Aktyor 1, Aktyor 2, Aktyor 3"
              className={ADMIN_INPUT}
            />
          )}
        </AdminField>

        <AdminField
          label="Poster rasmi (ixtiyoriy)"
          error={errors.posterUrl}
          hint="Rasmiy poster havolasi: /posters/film.jpg yoki https://… Boʻsh qoldirsangiz, pastdagi ikki rangdan naqsh yasaladi"
        >
          {(props) => (
            <input
              {...props}
              value={posterUrl}
              onChange={(event) => setPosterUrl(event.target.value)}
              placeholder="/posters/film.jpg"
              maxLength={400}
              className={`${ADMIN_INPUT} font-mono text-xs`}
            />
          )}
        </AdminField>

        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
          <Poster
            film={{
              id: isEdit ? film.id : title,
              genres: genres.split(',').map((g) => g.trim()).filter(Boolean),
              posterFrom: /^#[0-9a-fA-F]{6}$/.test(posterFrom) ? posterFrom : '#7a1220',
              posterTo: /^#[0-9a-fA-F]{6}$/.test(posterTo) ? posterTo : '#12060a',
              ...(posterUrl.trim() ? { posterUrl: posterUrl.trim() } : {}),
            }}
            className="aspect-[2/3] w-12 rounded-lg ring-1 ring-white/10"
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            Rasmiy poster mavjud boʻlsa, afisha va chiptada oʻsha koʻrsatiladi. Aks holda — yangi filmlar uchun — poster
            ikki rang va janrga mos naqshdan avtomatik yasaladi.
          </p>
        </div>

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
            {saving ? 'Saqlanmoqda…' : isEdit ? 'Saqlash' : 'Film qoʻshish'}
          </Button>
        </div>
      </form>
    </BottomSheet>
  )
}

function firstIssueByField(issues: FieldIssue[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of issues) if (out[issue.field] === undefined) out[issue.field] = issue.message
  return out
}
