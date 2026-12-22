import { useState } from 'react'

import type { Film } from '@/domain/types'

/**
 * Film artwork.
 *
 * Official key art (`posterUrl`, served from `/posters`) is shown edge to edge
 * in the 2:3 frame. Films without one — newly added in the admin panel — and
 * any image that fails to load fall back to art painted from the film's two
 * palette colours and a motif keyed to its genre: never a broken image, never
 * a blank box. The poster is decorative here (the title always sits beside
 * it as text), so the image carries an empty alt.
 */

function seedOf(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return (hash % 1000) / 1000
}

type MotifKind = 'shaft' | 'aperture' | 'bokeh' | 'weave'

function motifFor(genres: readonly string[]): MotifKind {
  const text = genres.join(' ').toLowerCase()
  if (text.includes('boʻyevik') || text.includes('triller') || text.includes('action')) return 'shaft'
  if (text.includes('ujas') || text.includes('horror') || text.includes('qoʻrq')) return 'aperture'
  if (text.includes('komed')) return 'bokeh'
  return 'weave'
}

function Motif({ motif, seed }: { motif: MotifKind; seed: number }) {
  const tilt = -18 + seed * 36
  const offset = 18 + seed * 22
  return (
    <svg viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
      {motif === 'shaft' ? (
        <g transform={`rotate(${tilt} 50 70)`} opacity="0.5">
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={-30 + i * 26 + offset * 0.2}
              y="-30"
              width={7 + (i % 2) * 4}
              height="200"
              fill="currentColor"
              opacity={0.5 - i * 0.09}
            />
          ))}
        </g>
      ) : null}

      {motif === 'aperture' ? (
        <>
          <circle cx={50} cy={62} r={30 + offset * 0.3} fill="currentColor" opacity="0.09" />
          <circle cx={50} cy={62} r={22 + offset * 0.2} fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
          <circle cx={50} cy={62} r={8} fill="currentColor" opacity="0.6" />
        </>
      ) : null}

      {motif === 'bokeh' ? (
        <g opacity="0.42">
          {[
            [32 + offset * 0.4, 44, 17],
            [66 - offset * 0.3, 56, 12],
            [44, 82 + offset * 0.2, 21],
            [70, 100, 9],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="currentColor" opacity={0.55 - i * 0.08} />
          ))}
        </g>
      ) : null}

      {motif === 'weave' ? (
        <g opacity="0.32">
          {[0, 1, 2, 3, 4].map((i) => (
            <rect
              key={i}
              x={i * 21 + offset * 0.15}
              y="0"
              width={4 + (i % 2) * 3}
              height="140"
              fill="currentColor"
              opacity={0.42 - i * 0.06}
            />
          ))}
        </g>
      ) : null}
    </svg>
  )
}

export function Poster({
  film,
  className = '',
  eager = false,
}: {
  film: Pick<Film, 'id' | 'genres' | 'posterFrom' | 'posterTo' | 'posterUrl'>
  className?: string
  /** Above-the-fold posters: load immediately instead of lazily. */
  eager?: boolean
}) {
  // Remember which URL failed rather than a boolean, so swapping the film
  // (e.g. in the admin editor preview) retries the new image.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = film.posterUrl
  const showImage = url !== undefined && url !== '' && failedUrl !== url

  return (
    <div
      data-poster={showImage ? 'image' : 'placeholder'}
      className={`relative shrink-0 overflow-hidden bg-black ${className}`}
    >
      {showImage ? (
        <>
          <img
            src={url}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            onError={() => setFailedUrl(url)}
            className="absolute inset-0 size-full object-cover"
          />
          {/* Soft top sheen + foot shadow so posters sit in the glass card. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.07),transparent_22%,transparent_78%,rgba(0,0,0,0.34))]"
          />
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0"
            style={{ backgroundImage: `linear-gradient(165deg, ${film.posterFrom}, ${film.posterTo})` }}
          />
          <span aria-hidden="true" className="absolute inset-0 text-white">
            <Motif motif={motifFor(film.genres)} seed={seedOf(film.id)} />
          </span>
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(115%_85%_at_50%_35%,transparent_35%,rgba(0,0,0,0.42))]"
          />
        </>
      )}
    </div>
  )
}
