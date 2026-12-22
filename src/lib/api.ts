import type { AgeCategory, AgeRating, Film, IsoDate, ProgrammeSession, SeatId, ShowtimeFormat } from '@/domain/types'

/* ==========================================================================
   Public API types
   ========================================================================== */

export interface CinemaInfo {
  name: string
  phone: string
  phoneHref: string
  telegram: string
  telegramUrl: string
  instagram: string
  instagramUrl: string
}

export interface PaymentInfo {
  provider: 'stripe' | 'demo'
  demo: boolean
  stripeConfigured: boolean
}

export interface ProgrammeData {
  now: string
  cinema: CinemaInfo
  payments: PaymentInfo
  days: IsoDate[]
  films: Film[]
  sessions: ProgrammeSession[]
  occupied: Record<string, string[]>
  seatsInHall: number
}

export interface BookingSeat {
  seatId: SeatId
  category: AgeCategory
  unitPriceUzs: number
}

export type BookingStatus = 'pending' | 'paid' | 'expired' | 'cancelled'

export interface BookingDetail {
  reference: string
  status: BookingStatus
  provider: 'demo' | 'stripe'
  totalUzs: number
  customerName: string
  phone: string
  createdAt: string
  expiresAt: string
  paidAt?: string
  seats: BookingSeat[]
  session?: ProgrammeSession
  film?: Pick<Film, 'id' | 'title' | 'genres' | 'ageRating' | 'durationMin' | 'posterFrom' | 'posterTo' | 'posterUrl'>
}

export interface CreateBookingInput {
  sessionId: string
  name: string
  phone: string
  seats: { seatId: SeatId; category: AgeCategory }[]
}

export interface CreateBookingResult {
  reference: string
  provider: 'demo' | 'stripe'
  totalUzs: number
  expiresAt: string
  checkoutUrl: string | null
}

/* ==========================================================================
   Admin API types
   ========================================================================== */

export interface AdminSession extends ProgrammeSession {
  active?: boolean
}

export interface SessionCount {
  seatsSold: number
  revenueUzs: number
  holds: number
}

export interface AdminProgrammeData {
  now: string
  today: IsoDate
  from: IsoDate
  to: IsoDate
  days: IsoDate[]
  films: Film[]
  sessions: ProgrammeSession[]
  counts: Record<string, SessionCount>
  seatsInHall: number
}

export interface AdminOverview {
  now: string
  today: IsoDate
  days: IsoDate[]
  seatsInHall: number
  payments: PaymentInfo
  stats: {
    today: { tickets: number; revenueUzs: number; bookings: number }
    week: { tickets: number; revenueUzs: number; bookings: number }
    lifetime: { tickets: number; revenueUzs: number; bookings: number }
    activeHolds: number
    sessionsToday: number
    upcomingSessions: number
  }
  series: { date: IsoDate; tickets: number; revenueUzs: number; bookings: number }[]
  sessionsToday: (SessionCount & {
    id: string
    time: string
    filmTitle: string
    hall: string
    format: ShowtimeFormat
    priceUzs: number
    startsAt: string
    ended: boolean
  })[]
  recent: {
    reference: string
    customerName: string
    phone: string
    status: BookingStatus
    provider: 'demo' | 'stripe'
    totalUzs: number
    createdAt: string
    paidAt?: string
    date: IsoDate
    time: string
    filmTitle: string
    seats: string[]
  }[]
}

export interface AdminBooking {
  reference: string
  sessionId: string
  customerName: string
  phone: string
  totalUzs: number
  status: BookingStatus
  provider: 'demo' | 'stripe'
  createdAt: string
  expiresAt: string
  paidAt?: string
  seats: string[]
  date: IsoDate
  time: string
  filmTitle: string
}

export interface SessionInput {
  movieId: string
  date: IsoDate
  time: string
  priceUzs: number
  format: ShowtimeFormat
  hall: string
}

export interface FilmInput {
  title: string
  genres: string[]
  ageRating: AgeRating
  durationMin: number
  posterFrom: string
  posterTo: string
  /** Official key art: `/posters/<file>` or an absolute https URL. Empty clears it. */
  posterUrl?: string
  minGroupSize: number
  director?: string
  cast?: string[]
}

export interface FieldIssue {
  field: string
  message: string
}

/* ==========================================================================
   Transport
   ========================================================================== */

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  readonly issues?: FieldIssue[]
  readonly seats?: string[]

  constructor(
    status: number,
    code: string,
    message: string,
    extra?: { fields?: Record<string, string>; issues?: FieldIssue[]; seats?: string[] },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    if (extra?.fields !== undefined) this.fields = extra.fields
    if (extra?.issues !== undefined) this.issues = extra.issues
    if (extra?.seats !== undefined) this.seats = extra.seats
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: {
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new ApiError(0, 'offline', 'Serverga ulanib boʻlmadi. Internet aloqasini tekshirib, qayta urinib koʻring.')
  }

  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // Non-JSON response (proxy error page etc.)
  }
  if (!response.ok) {
    const body = (data ?? {}) as {
      error?: string
      message?: string
      fields?: Record<string, string>
      issues?: FieldIssue[]
      seats?: string[]
    }
    throw new ApiError(response.status, body.error ?? 'unknown', body.message ?? 'Xatolik yuz berdi', {
      ...(body.fields !== undefined ? { fields: body.fields } : {}),
      ...(body.issues !== undefined ? { issues: body.issues } : {}),
      ...(body.seats !== undefined ? { seats: body.seats } : {}),
    })
  }
  return data as T
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

export const api = {
  programme: () => request<ProgrammeData>('/api/programme'),
  occupied: (sessionId: string) =>
    request<{ sessionId: string; occupied: SeatId[]; now: string }>(`/api/sessions/${encodeURIComponent(sessionId)}/occupied`),

  createBooking: (input: CreateBookingInput) =>
    request<CreateBookingResult>('/api/bookings', { method: 'POST', body: jsonBody(input) }),
  booking: (reference: string) => request<BookingDetail>(`/api/bookings/${encodeURIComponent(reference)}`),
  demoPay: (reference: string) =>
    request<BookingDetail>(`/api/bookings/${encodeURIComponent(reference)}/demo-pay`, { method: 'POST' }),
  confirmBooking: (reference: string) =>
    request<BookingDetail>(`/api/bookings/${encodeURIComponent(reference)}/confirm`, { method: 'POST' }),
  cancelBooking: (reference: string) =>
    request<BookingDetail>(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' }),
  lookupBookings: (phone: string) =>
    request<{ bookings: BookingDetail[] }>('/api/bookings/lookup', { method: 'POST', body: jsonBody({ phone }) }),

  admin: {
    login: (password: string) =>
      request<{ ok: true }>('/api/admin/login', { method: 'POST', body: jsonBody({ password }) }),
    logout: () => request<{ ok: true }>('/api/admin/logout', { method: 'POST' }),
    me: () => request<{ ok: true }>('/api/admin/me'),
    overview: () => request<AdminOverview>('/api/admin/overview'),
    programme: (from?: IsoDate, to?: IsoDate) => {
      const query = new URLSearchParams()
      if (from !== undefined) query.set('from', from)
      if (to !== undefined) query.set('to', to)
      const qs = query.toString()
      return request<AdminProgrammeData>(`/api/admin/programme${qs ? `?${qs}` : ''}`)
    },
    addSession: (input: SessionInput) =>
      request<ProgrammeSession>('/api/admin/sessions', { method: 'POST', body: jsonBody(input) }),
    updateSession: (id: string, patch: Partial<Omit<SessionInput, 'movieId' | 'date'>>) =>
      request<ProgrammeSession>(`/api/admin/sessions/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: jsonBody(patch),
      }),
    deleteSession: (id: string) =>
      request<{ ok: true }>(`/api/admin/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    addFilm: (input: FilmInput) =>
      request<Film>('/api/admin/films', { method: 'POST', body: jsonBody(input) }),
    updateFilm: (id: string, patch: Partial<FilmInput>) =>
      request<Film>(`/api/admin/films/${encodeURIComponent(id)}`, { method: 'PUT', body: jsonBody(patch) }),
    deleteFilm: (id: string) =>
      request<{ ok: true }>(`/api/admin/films/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    reset: () => request<{ ok: true }>('/api/admin/reset', { method: 'POST' }),
    bookings: (params?: { from?: IsoDate; to?: IsoDate; status?: string }) => {
      const query = new URLSearchParams()
      if (params?.from) query.set('from', params.from)
      if (params?.to) query.set('to', params.to)
      if (params?.status) query.set('status', params.status)
      const qs = query.toString()
      return request<{ now: string; bookings: AdminBooking[] }>(`/api/admin/bookings${qs ? `?${qs}` : ''}`)
    },
    cancelBooking: (reference: string) =>
      request<{ ok: true }>(`/api/admin/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' }),
  },
}
