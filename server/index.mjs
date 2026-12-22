/**
 * To'maris Cinema API.
 *
 * One process: JSON API under /api, plus the built SPA from dist/ when it
 * exists. Data lives in SQLite (server/data/cinema.db), so the customer's
 * phone and the admin's PC read and write the same programme, seats and
 * bookings.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'

import {
  addDays,
  cancelBooking,
  createPendingBooking,
  deactivateFilm,
  deleteSessionRow,
  ensureRollingWeek,
  expireStaleHolds,
  findBookingByStripeSession,
  getBooking,
  getFilm,
  getSession,
  insertFilm,
  insertSession,
  listBookings,
  listFilms,
  listSessions,
  markBookingPaid,
  occupiedSeats,
  openDb,
  resetWeek,
  rollingDays,
  SeatConflictError,
  sessionStartsAt,
  todayIso,
  updateFilmRow,
  updateSessionRow,
  bookingFromRow,
} from './db.mjs'
import { CINEMA } from './seed.mjs'
import {
  AGE_CATEGORIES,
  MAX_BOOKABLE_TOTAL_UZS,
  MAX_SEATS_PER_BOOKING,
  isSeatId,
  isValidDate,
  isValidTime,
  normaliseName,
  normalisePhone,
  ticketPriceUzs,
  totalSeats,
} from './pricing.mjs'
import {
  checkPassword,
  clearAdminCookie,
  createRateLimiter,
  isAdminRequest,
  issueAdminCookie,
} from './auth.mjs'
import {
  constructStripeEvent,
  createStripeCheckout,
  paymentConfig,
  publicPaymentInfo,
  retrieveStripeCheckout,
} from './payments.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const APP_VERSION = '2.0.0'

const FORMATS = ['2D', '3D', 'IMAX']
const AGE_RATINGS = ['6+', '12+', '16+', '18+']
const HEX_RE = /^#[0-9a-fA-F]{6}$/

export function createApp({ db = openDb(), env = process.env, now = () => new Date() } = {}) {
  const app = express()
  app.disable('x-powered-by')
  const config = paymentConfig(env)

  // Admin guard bound to this app's env (the cookie HMAC uses ADMIN_SESSION_SECRET).
  const requireAdmin = (req, res, next) => {
    if (isAdminRequest(req, env)) next()
    else res.status(401).json({ error: 'unauthorized', message: 'Admin sessiyasi kerak' })
  }

  const bookingLimiter = createRateLimiter({ limit: 40, windowMs: 60_000 })
  const lookupLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 })
  const loginLimiter = createRateLimiter({ limit: 10, windowMs: 15 * 60_000 })
  const demoLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 })

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    next()
  })

  // Stripe webhook needs the raw body, so it is registered before json parsing.
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    try {
      const event = constructStripeEvent(config, req.body, req.get('stripe-signature'))
      const object = event.data?.object
      const reference = object?.metadata?.reference ?? object?.client_reference_id
      if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        if (reference) markBookingPaid(db, reference, { provider: 'stripe', stripeSessionId: object.id }, now())
      } else if (event.type === 'checkout.session.expired') {
        if (reference) cancelBooking(db, reference)
      }
      res.json({ received: true })
    } catch (error) {
      res.status(400).json({ error: 'webhook_error', message: error.message })
    }
  })

  app.use(express.json({ limit: '64kb' }))

  const clientIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown'

  /* ========================================================================
     Public API
     ======================================================================== */

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: APP_VERSION, payments: publicPaymentInfo(config) })
  })

  /** Rolling window of bookable days: today + 6, plus any later day staff scheduled. */
  function publicDays(at) {
    const template = rollingDays(at)
    const last = template[template.length - 1]
    const horizon = addDays(todayIso(at), 30)
    const later = db
      .prepare('select distinct date from sessions where date > ? and date <= ? order by date')
      .all(last, horizon)
      .map((row) => row.date)
    return [...template, ...later]
  }

  function occupiedMap(at, sessionIds) {
    const iso = at.toISOString()
    const map = new Map()
    const rows = db
      .prepare(
        `select b.session_id as session_id, bs.seat_id as seat_id
           from booking_seats bs
           join bookings b on b.id = bs.booking_id
          where (b.status = 'paid' or (b.status = 'pending' and b.expires_at > ?))`,
      )
      .all(iso)
    for (const row of rows) {
      if (!map.has(row.session_id)) map.set(row.session_id, [])
      map.get(row.session_id).push(row.seat_id)
    }
    for (const id of sessionIds) if (!map.has(id)) map.set(id, [])
    return map
  }

  app.get('/api/programme', (_req, res) => {
    const at = now()
    ensureRollingWeek(db, at)
    expireStaleHolds(db, at)

    const days = publicDays(at)
    const first = days[0]
    const last = days[days.length - 1]
    const films = listFilms(db)
    const activeIds = new Set(films.map((film) => film.id))
    const sessions = listSessions(db, { from: first, to: last })
      .filter((session) => activeIds.has(session.movieId))
      .map((session) => {
        const startsAt = sessionStartsAt(session)
        return {
          ...session,
          startsAt: startsAt.toISOString(),
          bookable: startsAt.getTime() > at.getTime(),
        }
      })
    const occupied = occupiedMap(at, sessions.map((session) => session.id))

    res.json({
      now: at.toISOString(),
      cinema: CINEMA,
      payments: publicPaymentInfo(config),
      days,
      films,
      sessions,
      occupied: Object.fromEntries(occupied),
      seatsInHall: totalSeats(),
    })
  })

  app.get('/api/sessions/:id/occupied', (req, res) => {
    const session = getSession(db, req.params.id)
    if (!session) {
      res.status(404).json({ error: 'not_found', message: 'Seans topilmadi' })
      return
    }
    const at = now()
    res.json({ sessionId: session.id, occupied: occupiedSeats(db, session.id, at), now: at.toISOString() })
  })

  function bookingDetail(reference, at) {
    expireStaleHolds(db, at)
    const booking = getBooking(db, reference)
    if (!booking) return undefined
    const session = getSession(db, booking.sessionId)
    const film = session ? getFilm(db, session.movieId) : undefined
    let status = booking.status
    if (status === 'pending' && booking.expiresAt <= at.toISOString()) status = 'expired'
    return {
      reference: booking.reference,
      status,
      provider: booking.provider,
      totalUzs: booking.totalUzs,
      customerName: booking.customerName,
      phone: booking.phone,
      createdAt: booking.createdAt,
      expiresAt: booking.expiresAt,
      paidAt: booking.paidAt,
      seats: booking.seats.map((seat) => ({
        seatId: seat.seatId,
        category: seat.category,
        unitPriceUzs: seat.unitPriceUzs,
      })),
      session: session
        ? { ...session, startsAt: sessionStartsAt(session).toISOString() }
        : undefined,
      film: film
        ? {
            id: film.id,
            title: film.title,
            genres: film.genres,
            ageRating: film.ageRating,
            durationMin: film.durationMin,
            posterFrom: film.posterFrom,
            posterTo: film.posterTo,
            posterUrl: film.posterUrl,
          }
        : undefined,
    }
  }

  app.post('/api/bookings', async (req, res) => {
    if (!bookingLimiter(clientIp(req))) {
      res.status(429).json({ error: 'rate_limited', message: 'Juda koʻp soʻrov. Birozdan soʻng urinib koʻring.' })
      return
    }
    const at = now()
    const body = req.body ?? {}
    const name = normaliseName(body.name)
    const phone = normalisePhone(body.phone)
    if (name === null || phone === null) {
      res.status(422).json({
        error: 'validation',
        fields: { ...(name === null ? { name: 'Ism-familiyani toʻgʻri kiriting' } : {}), ...(phone === null ? { phone: 'Telefon raqamini toʻgʻri kiriting' } : {}) },
      })
      return
    }

    const session = typeof body.sessionId === 'string' ? getSession(db, body.sessionId) : undefined
    if (!session) {
      res.status(404).json({ error: 'session_not_found', message: 'Seans topilmadi' })
      return
    }
    const film = getFilm(db, session.movieId)
    if (!film) {
      res.status(404).json({ error: 'session_not_found', message: 'Film topilmadi' })
      return
    }

    if (sessionStartsAt(session).getTime() <= at.getTime()) {
      res.status(409).json({ error: 'session_started', message: 'Bu seans allaqachon boshlangan' })
      return
    }

    const rawSeats = Array.isArray(body.seats) ? body.seats : []
    if (rawSeats.length === 0 || rawSeats.length > MAX_SEATS_PER_BOOKING) {
      res.status(422).json({ error: 'invalid_seats', message: `1 tadan ${MAX_SEATS_PER_BOOKING} tagacha oʻrin tanlang` })
      return
    }
    const seen = new Set()
    const lines = []
    for (const item of rawSeats) {
      if (!isSeatId(item?.seatId) || !AGE_CATEGORIES.includes(item?.category) || seen.has(item.seatId)) {
        res.status(422).json({ error: 'invalid_seats', message: 'Oʻrinlar roʻyxati notoʻgʻri' })
        return
      }
      seen.add(item.seatId)
      lines.push({ seatId: item.seatId, category: item.category, unitPriceUzs: ticketPriceUzs(session, item.category) })
    }
    if (rawSeats.length < film.minGroupSize) {
      res.status(422).json({ error: 'group_minimum', message: `Bu seans uchun kamida ${film.minGroupSize} ta bilet kerak`, missing: film.minGroupSize - rawSeats.length })
      return
    }
    const totalUzs = lines.reduce((sum, line) => sum + line.unitPriceUzs, 0)
    if (totalUzs > MAX_BOOKABLE_TOTAL_UZS) {
      res.status(422).json({ error: 'over_limit', message: 'Summa chegarasidan oshdi' })
      return
    }

    const provider = config.provider
    let pending
    try {
      pending = createPendingBooking(db, { session, customerName: name, phone, lines, provider, holdMinutes: 15, now: at })
    } catch (error) {
      if (error instanceof SeatConflictError) {
        res.status(409).json({ error: 'seat_conflict', seats: error.seats, message: 'Tanlangan oʻrinlardan biri band qilingan' })
        return
      }
      throw error
    }

    if (provider === 'stripe') {
      try {
        const checkout = await createStripeCheckout({
          config,
          booking: { reference: pending.reference, totalUzs: pending.totalUzs },
          lines,
          film,
          session,
        })
        db.prepare('update bookings set stripe_session_id = ? where reference = ?').run(checkout.id, pending.reference)
        res.status(201).json({
          reference: pending.reference,
          provider,
          totalUzs: pending.totalUzs,
          expiresAt: pending.expiresAt,
          checkoutUrl: checkout.url,
        })
      } catch (error) {
        cancelBooking(db, pending.reference)
        console.error('[stripe] checkout session failed:', error.message)
        res.status(502).json({ error: 'payment_unavailable', message: 'Toʻlov tizimiga ulanib boʻlmadi. Birozdan soʻng urinib koʻring.' })
      }
      return
    }

    res.status(201).json({
      reference: pending.reference,
      provider,
      totalUzs: pending.totalUzs,
      expiresAt: pending.expiresAt,
      checkoutUrl: null,
    })
  })

  app.get('/api/bookings/:reference', (req, res) => {
    const detail = bookingDetail(req.params.reference.toUpperCase(), now())
    if (!detail) {
      res.status(404).json({ error: 'not_found', message: 'Bandlash topilmadi' })
      return
    }
    res.json(detail)
  })

  /** Demo sandbox: approves a simulated card payment for a pending demo booking. */
  app.post('/api/bookings/:reference/demo-pay', (req, res) => {
    if (!demoLimiter(clientIp(req))) {
      res.status(429).json({ error: 'rate_limited', message: 'Juda koʻp soʻrov' })
      return
    }
    if (providerIsStripe(config)) {
      res.status(403).json({ error: 'demo_disabled', message: 'Demo toʻlov bu serverda oʻchirilgan' })
      return
    }
    const at = now()
    const reference = req.params.reference.toUpperCase()
    const booking = getBooking(db, reference)
    if (!booking) {
      res.status(404).json({ error: 'not_found', message: 'Bandlash topilmadi' })
      return
    }
    if (booking.provider !== 'demo') {
      res.status(409).json({ error: 'not_demo', message: 'Bu bandlash Stripe orqali toʻlanadi' })
      return
    }
    if (booking.status === 'paid') {
      res.json(bookingDetail(reference, at))
      return
    }
    if (booking.status !== 'pending' || booking.expiresAt <= at.toISOString()) {
      // An expired hold stays `expired` (not `cancelled`) so the history reads truthfully.
      expireStaleHolds(db, at)
      res.status(409).json({ error: 'hold_expired', message: 'Bandlash muddati tugagan. Oʻrinlarni qaytadan tanlang.' })
      return
    }
    const result = markBookingPaid(db, reference, { provider: 'demo' }, at)
    if (result && result.lostSeats) {
      res.status(409).json({ error: 'seat_conflict', seats: result.lostSeats, message: 'Oʻrinlardan biri sizdan oldin band qilindi' })
      return
    }
    res.json(bookingDetail(reference, at))
  })

  /** Called when Stripe redirects back: verifies the payment with Stripe. */
  app.post('/api/bookings/:reference/confirm', async (req, res) => {
    const at = now()
    const reference = req.params.reference.toUpperCase()
    const booking = getBooking(db, reference)
    if (!booking) {
      res.status(404).json({ error: 'not_found', message: 'Bandlash topilmadi' })
      return
    }
    if (booking.status === 'pending' && booking.provider === 'stripe' && booking.stripeSessionId && config.stripeReady) {
      try {
        const result = await retrieveStripeCheckout(config, booking.stripeSessionId)
        if (result.paid) {
          const marked = markBookingPaid(db, reference, { provider: 'stripe', stripeSessionId: result.checkoutSessionId }, at)
          if (marked && marked.lostSeats) {
            res.status(409).json({ error: 'seat_conflict', seats: marked.lostSeats, message: 'Oʻrinlardan biri band qilindi' })
            return
          }
        } else if (result.expired) {
          cancelBooking(db, reference)
        }
      } catch (error) {
        console.error('[stripe] confirm failed:', error.message)
        res.status(502).json({ error: 'payment_unavailable', message: 'Toʻlovni tasdiqlab boʻlmadi' })
        return
      }
    }
    res.json(bookingDetail(reference, at))
  })

  app.post('/api/bookings/:reference/cancel', (req, res) => {
    const reference = req.params.reference.toUpperCase()
    const booking = getBooking(db, reference)
    if (!booking) {
      res.status(404).json({ error: 'not_found', message: 'Bandlash topilmadi' })
      return
    }
    if (booking.status === 'pending') cancelBooking(db, reference)
    res.json(bookingDetail(reference, now()))
  })

  /** "Chiptalarim": find bookings by the phone number used at checkout. */
  app.post('/api/bookings/lookup', (req, res) => {
    if (!lookupLimiter(clientIp(req))) {
      res.status(429).json({ error: 'rate_limited', message: 'Juda koʻp soʻrov. Birozdan soʻng urinib koʻring.' })
      return
    }
    const phone = normalisePhone(req.body?.phone)
    if (phone === null) {
      res.status(422).json({ error: 'validation', message: 'Telefon raqamini toʻgʻri kiriting' })
      return
    }
    const at = now()
    expireStaleHolds(db, at)
    const rows = db
      .prepare(
        `select distinct reference from bookings
          where phone = ? and status in ('paid', 'pending') and expires_at > ?
          order by created_at desc limit 20`,
      )
      .all(phone, new Date(at.getTime() - 60_000).toISOString())
    const today = todayIso(at)
    const bookings = rows
      .map((row) => bookingDetail(row.reference, at))
      .filter((detail) => detail && detail.status !== 'cancelled' && detail.status !== 'expired')
      .filter((detail) => detail.session && detail.session.date >= today)
      .sort((a, b) => (a.session.date + a.session.time).localeCompare(b.session.date + b.session.time))
    res.json({ bookings })
  })

  /* ========================================================================
     Admin API
     ======================================================================== */

  app.post('/api/admin/login', (req, res) => {
    if (!loginLimiter(clientIp(req))) {
      res.status(429).json({ error: 'rate_limited', message: 'Juda koʻp urinish. 15 daqiqadan soʻng qayta urinib koʻring.' })
      return
    }
    if (checkPassword(req.body?.password, env)) {
      res.setHeader('Set-Cookie', issueAdminCookie(env))
      res.json({ ok: true })
    } else {
      res.status(401).json({ error: 'invalid_password', message: 'Parol notoʻgʻri' })
    }
  })

  app.post('/api/admin/logout', (_req, res) => {
    res.setHeader('Set-Cookie', clearAdminCookie(env))
    res.json({ ok: true })
  })

  app.get('/api/admin/me', requireAdmin, (_req, res) => {
    res.json({ ok: true })
  })

  function sessionCounts(from, to, at) {
    const rows = db
      .prepare(
        `select s.id as id,
          (select count(*) from booking_seats bs join bookings b on b.id = bs.booking_id where b.session_id = s.id and b.status = 'paid') as seats_sold,
          (select coalesce(sum(bs.unit_price_uzs), 0) from booking_seats bs join bookings b on b.id = bs.booking_id where b.session_id = s.id and b.status = 'paid') as revenue_uzs,
          (select count(*) from booking_seats bs join bookings b on b.id = bs.booking_id where b.session_id = s.id and b.status = 'pending' and b.expires_at > ?) as holds
        from sessions s where s.date >= ? and s.date <= ?`,
      )
      .all(at.toISOString(), from, to)
    const out = {}
    for (const row of rows) {
      out[row.id] = { seatsSold: Number(row.seats_sold), revenueUzs: Number(row.revenue_uzs), holds: Number(row.holds) }
    }
    return out
  }

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const at = now()
    ensureRollingWeek(db, at)
    expireStaleHolds(db, at)
    const today = todayIso(at)
    const days = rollingDays(at)
    const weekEnd = days[days.length - 1]

    const paidForRange = (from, to) =>
      db
        .prepare(
          `select count(distinct b.id) as bookings, count(bs.seat_id) as tickets, coalesce(sum(bs.unit_price_uzs), 0) as revenue
             from bookings b
             join booking_seats bs on bs.booking_id = b.id
             join sessions s on s.id = b.session_id
            where b.status = 'paid' and s.date >= ? and s.date <= ?`,
        )
        .get(from, to)

    const todayPaid = paidForRange(today, today)
    const weekPaid = paidForRange(today, weekEnd)
    const lifetime = db
      .prepare(
        `select count(distinct b.id) as bookings, count(bs.seat_id) as tickets, coalesce(sum(bs.unit_price_uzs), 0) as revenue
           from bookings b join booking_seats bs on bs.booking_id = b.id where b.status = 'paid'`,
      )
      .get()
    const pendingHolds = db
      .prepare(`select count(distinct id) as n from bookings where status = 'pending' and expires_at > ?`)
      .get(at.toISOString()).n

    const series = days.map((date) => {
      const row = paidForRange(date, date)
      return { date, tickets: Number(row.tickets), revenueUzs: Number(row.revenue), bookings: Number(row.bookings) }
    })

    const counts = sessionCounts(today, weekEnd, at)
    const soldBySession = new Map()
    for (const row of db
      .prepare(
        `select b.session_id as session_id, count(*) as tickets, sum(bs.unit_price_uzs) as revenue
           from booking_seats bs join bookings b on b.id = bs.booking_id
          where b.status = 'paid' group by b.session_id`,
      )
      .all()) {
      soldBySession.set(row.session_id, { tickets: Number(row.tickets), revenueUzs: Number(row.revenue) })
    }

    const films = listFilms(db)
    const filmTitle = new Map(films.map((film) => [film.id, film.title]))
    const sessionsToday = listSessions(db, { from: today, to: today })
      .filter((session) => filmTitle.has(session.movieId))
      .map((session) => {
        const startsAt = sessionStartsAt(session)
        return {
          id: session.id,
          time: session.time,
          filmTitle: filmTitle.get(session.movieId),
          hall: session.hall,
          format: session.format,
          priceUzs: session.priceUzs,
          startsAt: startsAt.toISOString(),
          ended: startsAt.getTime() + (films.find((f) => f.id === session.movieId)?.durationMin ?? 100) * 60_000 < at.getTime(),
          ...(counts[session.id] ?? { seatsSold: 0, revenueUzs: 0, holds: 0 }),
        }
      })

    const recent = listBookings(db).slice(0, 8).map((booking) => ({
      reference: booking.reference,
      customerName: booking.customerName,
      phone: booking.phone,
      status: booking.status === 'pending' && booking.expiresAt <= at.toISOString() ? 'expired' : booking.status,
      provider: booking.provider,
      totalUzs: booking.totalUzs,
      createdAt: booking.createdAt,
      paidAt: booking.paidAt,
      date: booking.date,
      time: booking.time,
      filmTitle: booking.filmTitle,
      seats: booking.seats,
    }))

    res.json({
      now: at.toISOString(),
      today,
      days,
      seatsInHall: totalSeats(),
      payments: publicPaymentInfo(config),
      stats: {
        today: { tickets: Number(todayPaid.tickets), revenueUzs: Number(todayPaid.revenue), bookings: Number(todayPaid.bookings) },
        week: { tickets: Number(weekPaid.tickets), revenueUzs: Number(weekPaid.revenue), bookings: Number(weekPaid.bookings) },
        lifetime: { tickets: Number(lifetime.tickets), revenueUzs: Number(lifetime.revenue), bookings: Number(lifetime.bookings) },
        activeHolds: Number(pendingHolds),
        sessionsToday: sessionsToday.length,
        upcomingSessions: listSessions(db, { from: today, to: addDays(today, 30) }).length,
      },
      series,
      sessionsToday,
      topSessions: [...sessionsToday]
        .map((session) => ({ ...session, ...(soldBySession.get(session.id) ?? { tickets: 0, revenueUzs: 0 }) }))
        .filter((session) => session.tickets > 0)
        .sort((a, b) => b.tickets - a.tickets)
        .slice(0, 5),
      recent,
    })
  })

  app.get('/api/admin/programme', requireAdmin, (req, res) => {
    const at = now()
    ensureRollingWeek(db, at)
    expireStaleHolds(db, at)
    // Rolling week, plus any later day that staff scheduled individually.
    const rolling = rollingDays(at)
    const lastRolling = rolling[rolling.length - 1]
    const horizon = addDays(todayIso(at), 30)
    const later = db
      .prepare('select distinct date from sessions where date > ? and date <= ? order by date')
      .all(lastRolling, horizon)
      .map((row) => row.date)
    const windowDays = [...rolling, ...later]

    const from = isValidDate(req.query.from) ? req.query.from : todayIso(at)
    const to = isValidDate(req.query.to) ? req.query.to : windowDays[windowDays.length - 1]
    const days = []
    for (let date = from; date <= to; date = addDays(date, 1)) days.push(date)

    res.json({
      now: at.toISOString(),
      today: todayIso(at),
      from,
      to,
      days: windowDays,
      films: listFilms(db, { includeInactive: true }),
      sessions: listSessions(db, { from, to }).map((session) => ({
        ...session,
        startsAt: sessionStartsAt(session).toISOString(),
      })),
      counts: sessionCounts(from, to, at),
      seatsInHall: totalSeats(),
    })
  })

  function validateSessionInput(body, film, { partial = false } = {}) {
    const issues = []
    const out = {}
    if (!partial || body.time !== undefined) {
      if (typeof body.time !== 'string' || !isValidTime(body.time.trim())) issues.push({ field: 'time', message: 'Vaqt "HH:mm" koʻrinishida boʻlishi kerak' })
      else out.time = body.time.trim()
    }
    if (!partial || body.priceUzs !== undefined) {
      const price = typeof body.priceUzs === 'string' ? Number(body.priceUzs.replace(/\s/g, '')) : body.priceUzs
      if (!Number.isInteger(price) || price < 0 || price > 1_000_000) issues.push({ field: 'priceUzs', message: 'Narx butun son boʻlishi kerak (0 – 1 000 000 soʻm)' })
      else out.priceUzs = price
    }
    if (!partial || body.format !== undefined) {
      if (!FORMATS.includes(body.format)) issues.push({ field: 'format', message: 'Format 2D, 3D yoki IMAX boʻlishi kerak' })
      else out.format = body.format
    }
    if (!partial || body.hall !== undefined) {
      const hall = typeof body.hall === 'string' ? body.hall.trim() : ''
      if (!/^[A-Za-z0-9]{1,6}$/.test(hall)) issues.push({ field: 'hall', message: 'Zal nomi 1–6 ta harf yoki raqamdan iborat boʻlsin (masalan: 1)' })
      else out.hall = hall
    }
    if (film && out.time && out.time !== undefined) {
      const [h, m] = out.time.split(':').map(Number)
      if (h * 60 + m + (film.durationMin ?? 120) > 24 * 60) {
        issues.push({ field: 'time', message: `Film ${film.durationMin ?? 120} daqiqa davom etadi — yarim tundan oshib ketadi` })
      }
    }
    return { issues, out }
  }

  /**
   * Clash rules (same as the original client engine):
   *  - the same film at the same time on the same day is a duplicate;
   *  - two sessions in the same hall whose [start, start + duration) overlap.
   */
  function sessionClashes(candidate, ignoreId) {
    const issues = []
    const film = getFilm(db, candidate.movieId)
    const duration = (id) => getFilm(db, id)?.durationMin ?? 120
    const [hh, mm] = candidate.time.split(':').map(Number)
    const start = hh * 60 + mm
    const finish = start + (film?.durationMin ?? 120)
    const others = listSessions(db, { from: candidate.date, to: candidate.date })
    for (const other of others) {
      if (other.id === ignoreId) continue
      if (other.movieId === candidate.movieId && other.time === candidate.time) {
        issues.push({ field: 'time', message: 'Bu film bu kunda aynan shu vaqtda allaqachon bor' })
        continue
      }
      if (other.hall !== candidate.hall) continue
      const [oh, om] = other.time.split(':').map(Number)
      const otherStart = oh * 60 + om
      const otherFinish = otherStart + duration(other.movieId)
      if (start < otherFinish && otherStart < finish) {
        issues.push({ field: 'hall', message: `${other.hall}-zalda ${other.time} da boshqa seans bor (${getFilm(db, other.movieId)?.title ?? other.movieId})` })
      }
    }
    return issues
  }

  app.post('/api/admin/sessions', requireAdmin, (req, res) => {
    const at = now()
    const body = req.body ?? {}
    const film = typeof body.movieId === 'string' ? getFilm(db, body.movieId) : undefined
    const issues = []
    if (!film || film.active === false) issues.push({ field: 'movieId', message: 'Filmni tanlang' })
    const today = todayIso(at)
    const horizon = addDays(today, 30)
    if (!isValidDate(body.date)) issues.push({ field: 'date', message: 'Sanani tanlang' })
    else if (body.date < today) issues.push({ field: 'date', message: 'Oʻtgan kunga seans qoʻshib boʻlmaydi' })
    else if (body.date > horizon) issues.push({ field: 'date', message: `Kalgacha ${addDays(today, 30)} gacha seans qoʻshish mumkin` })

    const validated = validateSessionInput(body, film)
    issues.push(...validated.issues)
    if (issues.length > 0) {
      res.status(422).json({ error: 'validation', issues })
      return
    }
    const candidate = { id: '', movieId: body.movieId, date: body.date, ...validated.out }
    const clashes = sessionClashes(candidate)
    if (clashes.length > 0) {
      res.status(422).json({ error: 'validation', issues: clashes })
      return
    }
    const created = insertSession(db, { filmId: body.movieId, date: body.date, ...validated.out })
    res.status(201).json(created)
  })

  app.put('/api/admin/sessions/:id', requireAdmin, (req, res) => {
    const current = getSession(db, req.params.id)
    if (!current) {
      res.status(404).json({ error: 'not_found', message: 'Seans topilmadi' })
      return
    }
    const film = getFilm(db, current.movieId)
    const validated = validateSessionInput(req.body ?? {}, film, { partial: true })
    if (validated.issues.length > 0) {
      res.status(422).json({ error: 'validation', issues: validated.issues })
      return
    }
    const candidate = { ...current, ...validated.out }
    const clashes = sessionClashes(candidate, current.id)
    if (clashes.length > 0) {
      res.status(422).json({ error: 'validation', issues: clashes })
      return
    }
    res.json(updateSessionRow(db, current.id, validated.out))
  })

  app.delete('/api/admin/sessions/:id', requireAdmin, (req, res) => {
    const current = getSession(db, req.params.id)
    if (!current) {
      res.status(404).json({ error: 'not_found', message: 'Seans topilmadi' })
      return
    }
    const paid = db
      .prepare(`select count(*) as n from bookings where session_id = ? and status = 'paid'`)
      .get(current.id).n
    if (Number(paid) > 0) {
      res.status(409).json({ error: 'has_paid_bookings', message: `Bu seansda ${paid} ta toʻlangan bilet bor — oʻchirib boʻlmaydi` })
      return
    }
    deleteSessionRow(db, current.id)
    res.json({ ok: true })
  })

  const POSTER_URL_RE = /^(\/posters\/[A-Za-z0-9._-]+|https?:\/\/[^\s"'<>]{6,360})$/

  function validateFilmInput(body, { partial = false } = {}) {
    const issues = []
    const out = {}
    if (!partial || body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : ''
      if (title.length < 1 || title.length > 120) issues.push({ field: 'title', message: 'Nom 1–120 belgi boʻlsin' })
      else out.title = title
    }
    if (!partial || body.genres !== undefined) {
      const genres = Array.isArray(body.genres)
        ? body.genres.map((g) => String(g).trim()).filter(Boolean)
        : String(body.genres ?? '').split(',').map((g) => g.trim()).filter(Boolean)
      if (genres.length === 0 || genres.length > 4) issues.push({ field: 'genres', message: '1–4 ta janr kiriting' })
      else out.genres = genres
    }
    if (!partial || body.ageRating !== undefined) {
      if (!AGE_RATINGS.includes(body.ageRating)) issues.push({ field: 'ageRating', message: 'Yosh chegarasi 6+, 12+, 16+ yoki 18+ boʻlsin' })
      else out.ageRating = body.ageRating
    }
    if (!partial || body.durationMin !== undefined) {
      const duration = Number(body.durationMin)
      if (body.durationMin === '' || body.durationMin === null || body.durationMin === undefined || !Number.isInteger(duration) || duration < 20 || duration > 360) {
        issues.push({ field: 'durationMin', message: 'Davomiylik 20–360 daqiqa boʻlsin' })
      } else out.durationMin = duration
    }
    if (!partial || body.posterFrom !== undefined) {
      if (!HEX_RE.test(String(body.posterFrom))) issues.push({ field: 'posterFrom', message: 'Rang #RRGGBB koʻrinishida' })
      else out.posterFrom = body.posterFrom
    }
    if (!partial || body.posterTo !== undefined) {
      if (!HEX_RE.test(String(body.posterTo))) issues.push({ field: 'posterTo', message: 'Rang #RRGGBB koʻrinishida' })
      else out.posterTo = body.posterTo
    }
    if (body.minGroupSize !== undefined && body.minGroupSize !== '') {
      const min = Number(body.minGroupSize)
      if (!Number.isInteger(min) || min < 1 || min > MAX_SEATS_PER_BOOKING) issues.push({ field: 'minGroupSize', message: `1–${MAX_SEATS_PER_BOOKING} oraligʻida` })
      else out.minGroupSize = min
    }
    if (body.posterUrl !== undefined) {
      const url = typeof body.posterUrl === 'string' ? body.posterUrl.trim() : ''
      // Empty clears the image (back to generated art). Otherwise a site-local
      // path under /posters or an absolute http(s) URL.
      if (url === '') out.posterUrl = undefined
      else if (!POSTER_URL_RE.test(url)) issues.push({ field: 'posterUrl', message: 'Poster havolasi /posters/… yoki https://… boʻlsin' })
      else out.posterUrl = url
    }
    if (body.director !== undefined) out.director = String(body.director).trim() || undefined
    if (body.cast !== undefined) {
      const cast = (Array.isArray(body.cast) ? body.cast : String(body.cast).split(','))
        .map((c) => String(c).trim())
        .filter(Boolean)
      if (cast.length > 0 && cast.length !== 3) issues.push({ field: 'cast', message: 'Aktyorlar: 3 ta ism (vergul bilan) yoki boʻsh qoldiring' })
      else out.cast = cast.length === 3 ? cast : undefined
    }
    return { issues, out }
  }

  app.post('/api/admin/films', requireAdmin, (req, res) => {
    const body = req.body ?? {}
    const validated = validateFilmInput({ posterFrom: '#7a1220', posterTo: '#12060a', minGroupSize: 1, ...body })
    if (validated.issues.length > 0) {
      res.status(422).json({ error: 'validation', issues: validated.issues })
      return
    }
    const base = validated.out.title
      .toLowerCase()
      .replace(/[ʻʼ''`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24)
    let id = base || 'film'
    if (getFilm(db, id)) id = `${id}-${Date.now().toString(36).slice(-4)}`
    const created = insertFilm(db, { ...validated.out, id, minGroupSize: validated.out.minGroupSize ?? 1 })
    res.status(201).json(created)
  })

  app.put('/api/admin/films/:id', requireAdmin, (req, res) => {
    const current = getFilm(db, req.params.id)
    if (!current) {
      res.status(404).json({ error: 'not_found', message: 'Film topilmadi' })
      return
    }
    const validated = validateFilmInput(req.body ?? {}, { partial: true })
    if (validated.issues.length > 0) {
      res.status(422).json({ error: 'validation', issues: validated.issues })
      return
    }
    res.json(updateFilmRow(db, current.id, validated.out))
  })

  app.delete('/api/admin/films/:id', requireAdmin, (req, res) => {
    const current = getFilm(db, req.params.id)
    if (!current) {
      res.status(404).json({ error: 'not_found', message: 'Film topilmadi' })
      return
    }
    const upcoming = listSessions(db, { from: todayIso(now()) })
      .filter((session) => session.movieId === current.id)
    if (upcoming.length > 0) {
      res.status(409).json({ error: 'has_sessions', message: `Bu filmning ${upcoming.length} ta rejalashtirilgan seansi bor — avval ularni oʻchiring` })
      return
    }
    deactivateFilm(db, current.id)
    res.json({ ok: true })
  })

  app.post('/api/admin/reset', requireAdmin, (_req, res) => {
    resetWeek(db, now())
    res.json({ ok: true })
  })

  app.get('/api/admin/bookings', requireAdmin, (req, res) => {
    const at = now()
    expireStaleHolds(db, at)
    const from = isValidDate(req.query.from) ? req.query.from : undefined
    const to = isValidDate(req.query.to) ? req.query.to : undefined
    const status = typeof req.query.status === 'string' ? req.query.status : 'all'
    let rows = listBookings(db, from && to ? { from, to } : {})
    if (status !== 'all') {
      rows = rows.filter((row) => (row.status === 'pending' && row.expiresAt <= at.toISOString() ? 'expired' : row.status) === status)
    }
    res.json({
      now: at.toISOString(),
      bookings: rows.map((row) => ({
        ...row,
        status: row.status === 'pending' && row.expiresAt <= at.toISOString() ? 'expired' : row.status,
      })),
    })
  })

  app.post('/api/admin/bookings/:reference/cancel', requireAdmin, (req, res) => {
    const booking = getBooking(db, req.params.reference.toUpperCase())
    if (!booking) {
      res.status(404).json({ error: 'not_found', message: 'Bandlash topilmadi' })
      return
    }
    if (booking.status === 'paid') {
      res.status(409).json({ error: 'already_paid', message: 'Toʻlangan biletni bekor qilish hozircha qoʻlda amalga oshiriladi' })
      return
    }
    cancelBooking(db, booking.reference)
    res.json({ ok: true })
  })

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Endpoint topilmadi' })
  })

  /* ========================================================================
     Built SPA (production / single-process mode)
     ======================================================================== */

  const dist = path.join(ROOT, 'dist')
  if (existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }))
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next()
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(path.join(dist, 'index.html'))
    })
  }

  // JSON error handler: a thrown route error must not leak a stack trace.
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'bad_json', message: 'JSON notoʻgʻri' })
      return
    }
    console.error('[server] unhandled error:', error)
    res.status(500).json({ error: 'server_error', message: 'Server xatosi' })
  })

  return app
}

function providerIsStripe(config) {
  return config.provider === 'stripe'
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntry) {
  // `.env` in the project root (never committed). Real environment variables win.
  const envFile = path.join(ROOT, '.env')
  if (existsSync(envFile)) {
    try {
      process.loadEnvFile(envFile)
    } catch (error) {
      console.error('[api] could not read .env:', error.message)
    }
  }
  if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
    console.error('[api] ADMIN_PASSWORD must be set when NODE_ENV=production — refusing to start with the development default.')
    process.exit(1)
  }
  const port = Number(process.env.PORT || 8787)
  const app = createApp()
  app.listen(port, () => {
    const config = paymentConfig(process.env)
    console.log(`[api] To'maris Cinema API on http://localhost:${port} — payments: ${config.provider}${config.provider === 'demo' ? ' (sandbox)' : ''}`)
    if (config.provider === 'demo' && process.env.NODE_ENV === 'production') {
      console.warn('[api] PAYMENT_PROVIDER is demo in production — customers see the sandbox payment screen. Set PAYMENT_PROVIDER=stripe and STRIPE_SECRET_KEY to take real payments.')
    }
  })
}
