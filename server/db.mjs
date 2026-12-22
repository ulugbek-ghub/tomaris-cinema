/**
 * SQLite persistence (Node's built-in `node:sqlite` — no native build step).
 *
 * Every write that touches seats or money goes through a transaction here so a
 * half-written booking cannot exist: a pending booking always owns its seats,
 * and a seat is occupied for as long as a paid booking or a live hold points
 * at it.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { randomInt } from 'node:crypto'

import { FILMS, SESSION_TEMPLATE, ROLLING_DAYS } from './seed.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_PATH = path.join(HERE, 'data', 'cinema.db')

/**
 * Where the database file lives by default.
 *
 * Locally it sits next to the server (`server/data/cinema.db`). On a
 * serverless host (Vercel) the project directory is read-only, so the only
 * writable spot is the instance's `/tmp` — the demo deployment keeps its
 * programme and bookings there, knowing they reset when the instance recycles.
 */
function defaultDbPath() {
  if (process.env.VERCEL) return path.join(tmpdir(), 'tomaris-cinema.db')
  return DEFAULT_PATH
}

const SCHEMA = `
create table if not exists films (
  id text primary key,
  title text not null,
  genres text not null,
  age_rating text not null,
  duration_min integer,
  poster_from text not null default '#7a1220',
  poster_to text not null default '#12060a',
  poster_url text,
  min_group_size integer not null default 1,
  director text,
  cast text,
  active integer not null default 1,
  created_at text not null
);

create table if not exists sessions (
  id text primary key,
  film_id text not null references films(id),
  date text not null,
  time text not null,
  price_uzs integer not null,
  format text not null default '2D',
  hall text not null default '1',
  created_at text not null
);
create index if not exists sessions_date_idx on sessions(date);
create index if not exists sessions_film_idx on sessions(film_id);

create table if not exists seeded_dates (
  date text primary key,
  seeded_at text not null
);

create table if not exists bookings (
  id integer primary key autoincrement,
  reference text unique not null,
  session_id text not null references sessions(id),
  customer_name text not null,
  phone text not null,
  total_uzs integer not null,
  status text not null,
  provider text not null,
  stripe_session_id text,
  created_at text not null,
  expires_at text not null,
  paid_at text
);
create index if not exists bookings_ref_idx on bookings(reference);
create index if not exists bookings_session_idx on bookings(session_id);

create table if not exists booking_seats (
  booking_id integer not null references bookings(id) on delete cascade,
  seat_id text not null,
  category text not null,
  unit_price_uzs integer not null,
  primary key (booking_id, seat_id)
);

create table if not exists settings (
  key text primary key,
  value text not null
);
`

export function openDb(file = process.env.DATABASE_PATH || defaultDbPath()) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('pragma journal_mode = wal')
  db.exec('pragma foreign_keys = on')
  db.exec(SCHEMA)
  // Databases created before real posters existed lack the column; `create
  // table if not exists` does not add columns, so migrate in place.
  const filmColumns = db.prepare('pragma table_info(films)').all().map((column) => column.name)
  if (!filmColumns.includes('poster_url')) db.exec('alter table films add column poster_url text')
  return db
}

/* --------------------------------------------------------------------------
   Dates — all calendar days in the cinema's local time.
   -------------------------------------------------------------------------- */

export function toIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function fromIso(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso, days) {
  const date = fromIso(iso)
  date.setDate(date.getDate() + days)
  return toIso(date)
}

export function todayIso(now = new Date()) {
  return toIso(now)
}

/** Local timestamp for a session's start. */
export function sessionStartsAt(session) {
  const [y, m, d] = session.date.split('-').map(Number)
  const [hh, mm] = session.time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm, 0, 0)
}

export function rollingDays(now = new Date()) {
  const start = todayIso(now)
  return Array.from({ length: ROLLING_DAYS }, (_, i) => addDays(start, i))
}

/* --------------------------------------------------------------------------
   Row mapping
   -------------------------------------------------------------------------- */

function filmFromRow(row) {
  return {
    id: row.id,
    title: row.title,
    genres: JSON.parse(row.genres),
    ageRating: row.age_rating,
    durationMin: row.duration_min ?? undefined,
    posterFrom: row.poster_from,
    posterTo: row.poster_to,
    posterUrl: row.poster_url ?? undefined,
    minGroupSize: row.min_group_size,
    director: row.director ?? undefined,
    cast: row.cast ? JSON.parse(row.cast) : undefined,
    active: row.active === 1,
  }
}

function sessionFromRow(row) {
  return {
    id: row.id,
    movieId: row.film_id,
    date: row.date,
    time: row.time,
    priceUzs: row.price_uzs,
    format: row.format,
    hall: row.hall,
  }
}

function bookingFromRow(row) {
  return {
    reference: row.reference,
    sessionId: row.session_id,
    customerName: row.customer_name,
    phone: row.phone,
    totalUzs: row.total_uzs,
    status: row.status,
    provider: row.provider,
    stripeSessionId: row.stripe_session_id ?? undefined,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    paidAt: row.paid_at ?? undefined,
  }
}

/* --------------------------------------------------------------------------
   Seeding
   -------------------------------------------------------------------------- */

function seedFilms(db) {
  const insert = db.prepare(`
    insert into films (id, title, genres, age_rating, duration_min, poster_from, poster_to, poster_url,
                       min_group_size, director, cast, created_at)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(id) do nothing
  `)
  const now = new Date().toISOString()
  for (const film of FILMS) {
    insert.run(
      film.id,
      film.title,
      JSON.stringify(film.genres),
      film.ageRating,
      film.durationMin,
      film.posterFrom,
      film.posterTo,
      film.posterUrl ?? null,
      film.minGroupSize,
      film.director,
      film.cast ? JSON.stringify(film.cast) : null,
      now,
    )
  }
}

/**
 * Brings seed films in an older database up to date without touching anything
 * staff have edited: the poster is filled in whenever it is missing, and the
 * real runtimes / credits replace the original placeholder metadata (95 min,
 * no credits) once.
 */
function refreshSeedMetadata(db) {
  const setPoster = db.prepare(
    `update films set poster_url = ? where id = ? and (poster_url is null or poster_url = '')`,
  )
  for (const film of FILMS) {
    if (film.posterUrl) setPoster.run(film.posterUrl, film.id)
  }
  if (getSetting(db, 'seed_meta') !== '2') {
    const fill = db.prepare(
      `update films set duration_min = ?, director = ?, cast = ?
       where id = ? and duration_min = 95 and director is null and "cast" is null`,
    )
    for (const film of FILMS) {
      fill.run(film.durationMin, film.director, film.cast ? JSON.stringify(film.cast) : null, film.id)
    }
    setSetting(db, 'seed_meta', '2')
  }
}

function seedDate(db, date) {
  const insert = db.prepare(`
    insert or ignore into sessions (id, film_id, date, time, price_uzs, format, hall, created_at)
    values (?, ?, ?, ?, ?, '2D', '1', ?)
  `)
  const now = new Date().toISOString()
  for (const slot of SESSION_TEMPLATE) {
    insert.run(`s-${date}-${slot.time.replace(':', '')}-${slot.filmId}`, slot.filmId, date, slot.time, slot.priceUzs, now)
  }
  db.prepare('insert or ignore into seeded_dates (date, seeded_at) values (?, ?)').run(date, now)
}

function getSetting(db, key) {
  return db.prepare('select value from settings where key = ?').get(key)?.value
}

function setSetting(db, key, value) {
  db.prepare('insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value').run(key, value)
}

/**
 * Makes sure today and the next six days have a programme.
 *
 * A date is seeded at most once, ever: if staff deliberately delete a session
 * (or a whole day), the next request must not silently put it back. That is
 * what the `seeded_dates` ledger is for. The template is only re-applied by an
 * explicit admin "reset week".
 */
export function ensureRollingWeek(db, now = new Date()) {
  const today = todayIso(now)
  const firstRun = getSetting(db, 'seeded') !== '1'
  const days = rollingDays(now)

  db.exec('begin immediate')
  try {
    if (firstRun) {
      seedFilms(db)
      setSetting(db, 'seeded', '1')
    }
    refreshSeedMetadata(db)
    const seeded = db.prepare('select 1 from seeded_dates where date = ?')
    for (const date of days) {
      if (seeded.get(date)) continue
      // Only fill dates that are not behind the initial day.
      seedDate(db, date)
    }
    db.exec('commit')
  } catch (error) {
    db.exec('rollback')
    throw error
  }
  return days
}

/** Admin "start over": cancels live holds and re-applies the printed template. */
export function resetWeek(db, now = new Date()) {
  const days = rollingDays(now)
  db.exec('begin immediate')
  try {
    // Paid bookings on upcoming days are real sales and must survive a reset.
    // Holds and dead bookings are cleared with the sessions they point at.
    db.prepare(
      `delete from booking_seats where booking_id in (select id from bookings where status != 'paid')`,
    ).run()
    db.prepare(`delete from bookings where status != 'paid'`).run()

    const paidSessions = new Set(
      db.prepare(`select distinct session_id from bookings where status = 'paid'`).all().map((r) => r.session_id),
    )
    for (const row of db.prepare('select id from sessions').all()) {
      if (!paidSessions.has(row.id)) db.prepare('delete from sessions where id = ?').run(row.id)
    }
    db.exec('delete from seeded_dates')
    for (const date of days) {
      // `insert or ignore`: the template goes back in full, while any session
      // that already has paid seats (same deterministic id) is left untouched.
      seedDate(db, date)
    }
    db.exec('commit')
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

/* --------------------------------------------------------------------------
   Reads
   -------------------------------------------------------------------------- */

export function listFilms(db, { includeInactive = false } = {}) {
  const rows = includeInactive
    ? db.prepare('select * from films order by created_at, title').all()
    : db.prepare('select * from films where active = 1 order by created_at, title').all()
  return rows.map(filmFromRow)
}

export function getFilm(db, id) {
  const row = db.prepare('select * from films where id = ?').get(id)
  return row ? filmFromRow(row) : undefined
}

export function listSessions(db, { from, to } = {}) {
  let rows
  if (from && to) {
    rows = db.prepare('select * from sessions where date >= ? and date <= ? order by date, time').all(from, to)
  } else if (from) {
    rows = db.prepare('select * from sessions where date >= ? order by date, time').all(from)
  } else {
    rows = db.prepare('select * from sessions order by date, time').all()
  }
  return rows.map(sessionFromRow)
}

export function getSession(db, id) {
  const row = db.prepare('select * from sessions where id = ?').get(id)
  return row ? sessionFromRow(row) : undefined
}

/* --------------------------------------------------------------------------
   Occupancy & holds
   -------------------------------------------------------------------------- */

/** Lazily expires pending holds whose time ran out. */
export function expireStaleHolds(db, now = new Date()) {
  const iso = now.toISOString()
  db.exec('begin immediate')
  try {
    db.prepare(`update bookings set status = 'expired' where status = 'pending' and expires_at <= ?`).run(iso)
    db.exec('commit')
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

/**
 * A seat is taken for a session by any paid booking, or by a pending booking
 * whose hold has not run out.
 */
export function occupiedSeats(db, sessionId, now = new Date()) {
  expireStaleHolds(db, now)
  const rows = db
    .prepare(
      `select bs.seat_id
         from booking_seats bs
         join bookings b on b.id = bs.booking_id
        where b.session_id = ?
          and (b.status = 'paid' or (b.status = 'pending' and b.expires_at > ?))`,
    )
    .all(sessionId, now.toISOString())
  return rows.map((r) => r.seat_id)
}

/* --------------------------------------------------------------------------
   Bookings
   -------------------------------------------------------------------------- */

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function newReference(db) {
  const exists = db.prepare('select 1 from bookings where reference = ?')
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let body = ''
    for (let i = 0; i < 6; i += 1) body += REF_ALPHABET[randomInt(REF_ALPHABET.length)]
    const reference = `TC-${body}`
    if (!exists.get(reference)) return reference
  }
  throw new Error('could not allocate a booking reference')
}

export { bookingFromRow }

export function getBooking(db, reference) {
  const row = db.prepare('select * from bookings where reference = ?').get(reference)
  if (!row) return undefined
  const seats = db
    .prepare('select seat_id, category, unit_price_uzs from booking_seats where booking_id = ? order by seat_id')
    .all(row.id)
    .map((s) => ({ seatId: s.seat_id, category: s.category, unitPriceUzs: s.unit_price_uzs }))
  return { ...bookingFromRow(row), id: row.id, seats }
}

export function listBookings(db, { from, to } = {}) {
  let rows
  if (from && to) {
    rows = db
      .prepare(
        `select b.*, s.date as session_date, s.time as session_time, f.title as film_title
           from bookings b
           join sessions s on s.id = b.session_id
           join films f on f.id = s.film_id
          where s.date >= ? and s.date <= ?
          order by b.created_at desc`,
      )
      .all(from, to)
  } else {
    rows = db
      .prepare(
        `select b.*, s.date as session_date, s.time as session_time, f.title as film_title
           from bookings b
           join sessions s on s.id = b.session_id
           join films f on f.id = s.film_id
          order by b.created_at desc
          limit 300`,
      )
      .all()
  }
  return rows.map((row) => ({
    ...bookingFromRow(row),
    seats: db.prepare('select seat_id from booking_seats where booking_id = ? order by seat_id').all(row.id).map((s) => s.seat_id),
    date: row.session_date,
    time: row.session_time,
    filmTitle: row.film_title,
  }))
}

/**
 * Creates a pending booking holding the given seats. Throws `SeatConflictError`
 * (listing the seats already taken) when any requested seat is occupied.
 */
export class SeatConflictError extends Error {
  constructor(seats) {
    super('seats taken')
    this.seats = seats
  }
}

export function createPendingBooking(db, { session, customerName, phone, lines, provider, holdMinutes = 15, now = new Date() }) {
  const iso = now.toISOString()
  const expiresAt = new Date(now.getTime() + holdMinutes * 60_000).toISOString()
  const totalUzs = lines.reduce((sum, line) => sum + line.unitPriceUzs, 0)

  db.exec('begin immediate')
  try {
    // Re-check inside the write transaction so two simultaneous checkouts for
    // the same seat cannot both pass.
    const taken = new Set(
      db
        .prepare(
          `select bs.seat_id
             from booking_seats bs
             join bookings b on b.id = bs.booking_id
            where b.session_id = ?
              and (b.status = 'paid' or (b.status = 'pending' and b.expires_at > ?))`,
        )
        .all(session.id, iso)
        .map((r) => r.seat_id),
    )
    const conflicts = lines.filter((line) => taken.has(line.seatId)).map((line) => line.seatId)
    if (conflicts.length > 0) {
      db.exec('rollback')
      throw new SeatConflictError(conflicts)
    }

    const reference = newReference(db)
    const result = db
      .prepare(
        `insert into bookings (reference, session_id, customer_name, phone, total_uzs, status, provider, created_at, expires_at)
         values (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      )
      .run(reference, session.id, customerName, phone, totalUzs, provider, iso, expiresAt)
    const bookingId = Number(result.lastInsertRowid)
    const insertSeat = db.prepare(
      'insert into booking_seats (booking_id, seat_id, category, unit_price_uzs) values (?, ?, ?, ?)',
    )
    for (const line of lines) insertSeat.run(bookingId, line.seatId, line.category, line.unitPriceUzs)

    db.exec('commit')
    return { bookingId, reference, totalUzs, expiresAt }
  } catch (error) {
    if (!(error instanceof SeatConflictError)) {
      try {
        db.exec('rollback')
      } catch {
        /* already rolled back */
      }
    }
    throw error
  }
}

export function markBookingPaid(db, reference, { provider, stripeSessionId } = {}, now = new Date()) {
  db.exec('begin immediate')
  try {
    const row = db.prepare('select * from bookings where reference = ?').get(reference)
    if (!row) {
      db.exec('rollback')
      return undefined
    }
    if (row.status === 'paid') {
      db.exec('commit')
      return getBooking(db, reference)
    }
    // A hold may have expired while the customer was on the payment page. The
    // seats are only re-granted if nobody else has taken them since.
    const taken = new Set(
      db
        .prepare(
          `select bs.seat_id
             from booking_seats bs
             join bookings b on b.id = bs.booking_id
            where b.session_id = ? and b.id != ?
              and (b.status = 'paid' or (b.status = 'pending' and b.expires_at > ?))`,
        )
        .all(row.session_id, row.id, now.toISOString())
        .map((r) => r.seat_id),
    )
    const mine = db.prepare('select seat_id from booking_seats where booking_id = ?').all(row.id).map((r) => r.seat_id)
    const lost = mine.filter((seat) => taken.has(seat))
    if (lost.length > 0) {
      db.prepare(`update bookings set status = 'cancelled' where id = ?`).run(row.id)
      db.exec('commit')
      return { lostSeats: lost }
    }
    db.prepare(
      `update bookings set status = 'paid', paid_at = ?, provider = coalesce(?, provider),
              stripe_session_id = coalesce(?, stripe_session_id) where id = ?`,
    ).run(now.toISOString(), provider ?? null, stripeSessionId ?? null, row.id)
    db.exec('commit')
    return getBooking(db, reference)
  } catch (error) {
    try {
      db.exec('rollback')
    } catch {
      /* ignore */
    }
    throw error
  }
}

export function cancelBooking(db, reference) {
  const row = db.prepare('select id, status from bookings where reference = ?').get(reference)
  if (!row) return undefined
  if (row.status === 'cancelled') return getBooking(db, reference)
  db.prepare(`update bookings set status = 'cancelled' where id = ?`).run(row.id)
  return getBooking(db, reference)
}

export function findBookingByStripeSession(db, stripeSessionId) {
  const row = db.prepare('select reference from bookings where stripe_session_id = ?').get(stripeSessionId)
  return row ? getBooking(db, row.reference) : undefined
}

/* --------------------------------------------------------------------------
   Admin mutations
   -------------------------------------------------------------------------- */

export function insertSession(db, { filmId, date, time, priceUzs, format, hall }) {
  const id = `s-${date}-${time.replace(':', '')}-${filmId}-${randomInt(1000, 9999)}`
  db.prepare(
    `insert into sessions (id, film_id, date, time, price_uzs, format, hall, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, filmId, date, time, priceUzs, format, hall, new Date().toISOString())
  // Mark the day as touched so the template never overwrites staff edits.
  db.prepare('insert or ignore into seeded_dates (date, seeded_at) values (?, ?)').run(date, new Date().toISOString())
  return getSession(db, id)
}

export function updateSessionRow(db, id, patch) {
  const current = getSession(db, id)
  if (!current) return undefined
  const next = { ...current, ...patch }
  db.prepare('update sessions set time = ?, price_uzs = ?, format = ?, hall = ? where id = ?').run(
    next.time,
    next.priceUzs,
    next.format,
    next.hall,
    id,
  )
  return getSession(db, id)
}

export function deleteSessionRow(db, id) {
  db.exec('begin immediate')
  try {
    // Unpaid holds and dead bookings do not survive their session; paid ones
    // block deletion in the route above.
    db.prepare(
      `delete from booking_seats where booking_id in (select id from bookings where session_id = ? and status != 'paid')`,
    ).run(id)
    db.prepare(`delete from bookings where session_id = ? and status != 'paid'`).run(id)
    db.prepare('delete from sessions where id = ?').run(id)
    db.exec('commit')
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

export function insertFilm(db, film) {
  db.prepare(
    `insert into films (id, title, genres, age_rating, duration_min, poster_from, poster_to, poster_url, min_group_size, director, cast, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    film.id,
    film.title,
    JSON.stringify(film.genres),
    film.ageRating,
    film.durationMin ?? null,
    film.posterFrom,
    film.posterTo,
    film.posterUrl || null,
    film.minGroupSize ?? 1,
    film.director ?? null,
    film.cast ? JSON.stringify(film.cast) : null,
    new Date().toISOString(),
  )
  return getFilm(db, film.id)
}

export function updateFilmRow(db, id, patch) {
  const current = getFilm(db, id)
  if (!current) return undefined
  const next = { ...current, ...patch }
  db.prepare(
    `update films set title = ?, genres = ?, age_rating = ?, duration_min = ?, poster_from = ?, poster_to = ?,
            poster_url = ?, min_group_size = ?, director = ?, cast = ?, active = ? where id = ?`,
  ).run(
    next.title,
    JSON.stringify(next.genres),
    next.ageRating,
    next.durationMin ?? null,
    next.posterFrom,
    next.posterTo,
    next.posterUrl || null,
    next.minGroupSize,
    next.director || null,
    next.cast && next.cast.length > 0 ? JSON.stringify(next.cast) : null,
    next.active === 0 || next.active === false ? 0 : 1,
    id,
  )
  return getFilm(db, id)
}

/** Soft-delete: a film with history is deactivated so old bookings keep their title. */
export function deactivateFilm(db, id) {
  db.prepare('update films set active = 0 where id = ?').run(id)
}
