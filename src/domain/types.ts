/** Shared domain types. The server is the source of truth; these mirror its JSON. */

export const AGE_CATEGORIES = ['under3', 'child', 'adult'] as const
export type AgeCategory = (typeof AGE_CATEGORIES)[number]

export const AGE_RATINGS = ['6+', '12+', '16+', '18+'] as const
export type AgeRating = (typeof AGE_RATINGS)[number]

export type IsoDate = string
export type SeatId = string
export type TimeOfDay = string
export type ShowtimeFormat = '2D' | '3D' | 'IMAX'

/** The two fields pricing needs from a session. */
export interface Showtime {
  time: TimeOfDay
  priceUzs: number
}

export interface Film {
  id: string
  title: string
  genres: string[]
  ageRating: AgeRating
  durationMin?: number
  posterFrom: string
  posterTo: string
  /** Official key art served from /posters (e.g. `/posters/fakerlar.jpg`). */
  posterUrl?: string
  minGroupSize: number
  director?: string
  cast?: string[]
  active?: boolean
}

export interface ProgrammeSession extends Showtime {
  id: string
  movieId: string
  date: IsoDate
  format: ShowtimeFormat
  hall: string
  startsAt: string
  bookable?: boolean
}

export interface Seat {
  id: SeatId
  row: string
  number: number
  tier: 'standard' | 'comfort' | 'vip'
  side: 'left' | 'center' | 'right'
}
