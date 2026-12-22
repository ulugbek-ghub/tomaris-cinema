/**
 * Backend integration tests. Run with `npm run test:server` (node --test).
 * Each test opens its own in-memory SQLite database and a real HTTP listener
 * on an ephemeral port, so the suite exercises the same code path as production.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import Stripe from 'stripe'

import { openDb } from './db.mjs'
import { createApp } from './index.mjs'
import { paymentConfig, toStripeAmount } from './payments.mjs'
import { normaliseName, normalisePhone, ticketPriceUzs, isSeatId } from './pricing.mjs'

/** 16 Dec 2026, 09:00 local — before the first session (10:00). */
const START = () => new Date(2026, 11, 16, 9, 0, 0)
const ADMIN_PASSWORD = 'test-password'

function makeEnv(extra = {}) {
  return {
    NODE_ENV: 'test',
    ADMIN_PASSWORD,
    ADMIN_SESSION_SECRET: 'test-session-secret-0123456789',
    ...extra,
  }
}

async function startApp({ env = {}, initial = START() } = {}) {
  const clock = { value: initial }
  const db = openDb(':memory:')
  const app = createApp({ db, env: makeEnv(env), now: () => clock.value })
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  const base = `http://127.0.0.1:${server.address().port}`

  async function call(path, { method = 'GET', body, cookie, headers = {} } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    })
    const text = await response.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
    return { status: response.status, data, headers: response.headers }
  }

  async function login(password = ADMIN_PASSWORD) {
    const response = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    if (response.status !== 200) return null
    const [cookieHeader] = response.headers.getSetCookie()
    return cookieHeader.split(';')[0]
  }

  return { db, clock, base, call, login, close: () => new Promise((resolve) => server.close(resolve)) }
}

const BOOKING = {
  name: 'Sardor Karimov',
  phone: '+998 90 123 45 67',
  seats: [
    { seatId: 'A-1', category: 'adult' },
    { seatId: 'A-2', category: 'child' },
    { seatId: 'A-3', category: 'under3' },
  ],
}

async function programme(app) {
  const { status, data } = await app.call('/api/programme')
  assert.equal(status, 200)
  return data
}

function findSession(data, { date, time, movieId }) {
  const session = data.sessions.find((s) => s.date === date && s.time === time && s.movieId === movieId)
  assert.ok(session, `session ${date} ${time} ${movieId} should exist`)
  return session
}

/* ==========================================================================
   Server pricing mirror
   ========================================================================== */

test('pricing mirror matches the house rules', () => {
  const daytime = { time: '10:00', priceUzs: 40_000 }
  const evening = { time: '19:10', priceUzs: 60_000 }
  assert.equal(ticketPriceUzs(daytime, 'adult'), 40_000)
  assert.equal(ticketPriceUzs(daytime, 'child'), 40_000)
  assert.equal(ticketPriceUzs(daytime, 'under3'), 0)
  assert.equal(ticketPriceUzs(evening, 'child'), 60_000, '3–7 pays full price from 18:00')
  assert.equal(ticketPriceUzs(evening, 'under3'), 0, 'under 3 is always free')
  // 18:00 sharp counts as evening.
  assert.equal(ticketPriceUzs({ time: '18:00', priceUzs: 60_000 }, 'child'), 60_000)
  assert.equal(ticketPriceUzs({ time: '17:59', priceUzs: 50_000 }, 'child'), 40_000)
})

test('phone, name and seat validation', () => {
  assert.equal(normalisePhone('+998 90 123 45 67'), '+998901234567')
  assert.equal(normalisePhone('901234567'), '+998901234567')
  assert.equal(normalisePhone('8 90 123 45 67'), '+998901234567')
  assert.equal(normalisePhone('12345'), null)
  assert.equal(normalisePhone('+7 999 123 45 67'), null)
  assert.equal(normalisePhone('+998 12 123 45 67'), null, 'unknown operator code')
  assert.equal(normaliseName('  Sardor   Karimov '), 'Sardor Karimov')
  assert.equal(normaliseName('A'), null)
  assert.equal(normaliseName('Sardor 2'), null)
  assert.equal(isSeatId('A-1'), true)
  assert.equal(isSeatId('E-16'), true)
  assert.equal(isSeatId('F-1'), false)
  assert.equal(isSeatId('A-17'), false)
})

/* ==========================================================================
   Public programme
   ========================================================================== */

test('programme is seeded from the printed schedule on the rolling week', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const data = await programme(app)

  assert.deepEqual(data.days, [
    '2026-12-16',
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
    '2026-12-20',
    '2026-12-21',
    '2026-12-22',
  ])
  assert.equal(data.cinema.phone, '94-311-66-77')
  assert.equal(data.cinema.telegram, '@tomariscinema')
  assert.equal(data.payments.provider, 'demo')

  const titles = data.films.map((f) => f.title).sort()
  assert.deepEqual(titles, [
    'Женщина в черном. Восставшая',
    'Жестокая ночь 2',
    'Знакомство с Факерами: Новая глава',
    'Призрачный солдат',
  ])
  assert.equal(data.sessions.length, 49)
  assert.equal(data.seatsInHall, 80)

  const today = data.sessions.filter((s) => s.date === '2026-12-16').map((s) => `${s.time} ${s.movieId} ${s.priceUzs}`)
  assert.deepEqual(today, [
    '10:00 fakerlar 40000',
    '11:50 prizrachnyy-soldat 50000',
    '13:30 zhestokaya-noch-2 50000',
    '15:30 zhenshchina-v-chernom 50000',
    '17:10 zhestokaya-noch-2 50000',
    '19:10 prizrachnyy-soldat 60000',
    '20:45 zhestokaya-noch-2 60000',
  ])

  // Every seeded session is still in the future at 09:00.
  assert.ok(data.sessions.filter((s) => s.date === '2026-12-16').every((s) => s.bookable))

  // Fetching again does not duplicate anything.
  const again = await programme(app)
  assert.equal(again.sessions.length, 49)
})

test('the week rolls forward without overwriting staff edits', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const cookie = await app.login()
  await programme(app)

  const data = await programme(app)
  const tomorrowTen = findSession(data, { date: '2026-12-17', time: '10:00', movieId: 'fakerlar' })
  const updated = await app.call(`/api/admin/sessions/${tomorrowTen.id}`, {
    method: 'PUT',
    cookie,
    body: { priceUzs: 45000, time: '10:15' },
  })
  assert.equal(updated.status, 200)

  app.clock.value = new Date(2026, 11, 17, 9, 0, 0)
  const next = await programme(app)

  assert.deepEqual(next.days, [
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
    '2026-12-20',
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
  ])
  // 16 Dec has dropped out; 23 Dec was seeded on first view.
  assert.equal(next.sessions.some((s) => s.date === '2026-12-16'), false)
  assert.equal(next.sessions.filter((s) => s.date === '2026-12-23').length, 7)

  // The edited session on the 17th kept both its new time and price.
  const edited = next.sessions.find((s) => s.id === tomorrowTen.id)
  assert.equal(edited.time, '10:15')
  assert.equal(edited.priceUzs, 45000)
  const tenOClock = next.sessions.find((s) => s.date === '2026-12-17' && s.time === '10:00')
  assert.equal(tenOClock, undefined, 'the template did not re-create 10:00 over the edit')

  // Sessions that already started are not bookable.
  app.clock.value = new Date(2026, 11, 17, 10, 20, 0)
  const later = await programme(app)
  assert.equal(findSession(later, { date: '2026-12-17', time: '10:15', movieId: 'fakerlar' }).bookable, false)
  assert.equal(findSession(later, { date: '2026-12-17', time: '11:50', movieId: 'prizrachnyy-soldat' }).bookable, true)
})

/* ==========================================================================
   Booking lifecycle
   ========================================================================== */

test('booking: price, hold, conflict, demo payment, lookup', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-16', time: '10:00', movieId: 'fakerlar' })

  const created = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING },
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.provider, 'demo')
  assert.equal(created.data.totalUzs, 80_000, '40 000 adult + 40 000 child + free infant')
  assert.equal(created.data.checkoutUrl, null)
  assert.match(created.data.reference, /^TC-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
  const reference = created.data.reference

  // The hold is visible to other customers.
  const occupied = await app.call(`/api/sessions/${encodeURIComponent(session.id)}/occupied`)
  assert.deepEqual(occupied.data.occupied.sort(), ['A-1', 'A-2', 'A-3'])

  // Somebody else cannot take the same seat while the hold is live.
  const conflict = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING, phone: '93 555 44 33', seats: [{ seatId: 'A-1', category: 'adult' }] },
  })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.data.error, 'seat_conflict')
  assert.deepEqual(conflict.data.seats, ['A-1'])

  // Before payment the booking is pending.
  const pending = await app.call(`/api/bookings/${reference}`)
  assert.equal(pending.data.status, 'pending')
  assert.equal(pending.data.session.time, '10:00')

  // Demo card approved.
  const paid = await app.call(`/api/bookings/${reference}/demo-pay`, { method: 'POST' })
  assert.equal(paid.status, 200)
  assert.equal(paid.data.status, 'paid')
  assert.ok(paid.data.paidAt)
  assert.equal(paid.data.seats.length, 3)
  assert.equal(paid.data.film.title, 'Знакомство с Факерами: Новая глава')

  // Seats stay occupied after payment; paying twice is idempotent.
  const paidAgain = await app.call(`/api/bookings/${reference}/demo-pay`, { method: 'POST' })
  assert.equal(paidAgain.status, 200)
  assert.equal(paidAgain.data.status, 'paid')
  const occupiedAfter = await app.call(`/api/sessions/${encodeURIComponent(session.id)}/occupied`)
  assert.deepEqual(occupiedAfter.data.occupied.sort(), ['A-1', 'A-2', 'A-3'])

  // A paid booking cannot be cancelled by the customer.
  const cancelPaid = await app.call(`/api/bookings/${reference}/cancel`, { method: 'POST' })
  assert.equal(cancelPaid.data.status, 'paid')

  // Lookup by any phone format finds it.
  const lookup = await app.call('/api/bookings/lookup', { method: 'POST', body: { phone: '90 123 45 67' } })
  assert.equal(lookup.status, 200)
  assert.equal(lookup.data.bookings.length, 1)
  assert.equal(lookup.data.bookings[0].reference, reference)

  const otherPhone = await app.call('/api/bookings/lookup', { method: 'POST', body: { phone: '99 000 00 00' } })
  assert.equal(otherPhone.data.bookings.length, 0)
})

test('cancelling a pending hold releases its seats', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-16', time: '13:30', movieId: 'zhestokaya-noch-2' })

  const created = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, name: 'Dilnoza Aliyeva', phone: '935554433', seats: [{ seatId: 'B-5', category: 'adult' }] },
  })
  assert.equal(created.status, 201)

  const cancelled = await app.call(`/api/bookings/${created.data.reference}/cancel`, { method: 'POST' })
  assert.equal(cancelled.data.status, 'cancelled')

  const occupied = await app.call(`/api/sessions/${encodeURIComponent(session.id)}/occupied`)
  assert.deepEqual(occupied.data.occupied, [])

  const rebook = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, name: 'Dilnoza Aliyeva', phone: '935554433', seats: [{ seatId: 'B-5', category: 'adult' }] },
  })
  assert.equal(rebook.status, 201)
  assert.equal(rebook.data.totalUzs, 50_000)
})

test('an expired hold frees the seats and cannot be paid', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-17', time: '19:10', movieId: 'prizrachnyy-soldat' })

  const created = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, name: 'Jasur Toshmatov', phone: '977771122', seats: [{ seatId: 'C-8', category: 'adult' }] },
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.totalUzs, 60_000)
  const reference = created.data.reference

  // 15 minutes later the hold is gone.
  app.clock.value = new Date(2026, 11, 16, 9, 16, 0)

  const occupied = await app.call(`/api/sessions/${encodeURIComponent(session.id)}/occupied`)
  assert.deepEqual(occupied.data.occupied, [])

  const late = await app.call(`/api/bookings/${reference}/demo-pay`, { method: 'POST' })
  assert.equal(late.status, 409)
  assert.equal(late.data.error, 'hold_expired')

  const detail = await app.call(`/api/bookings/${reference}`)
  assert.equal(detail.data.status, 'expired')

  // The seat can now be bought by someone else.
  const other = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, name: 'Kamola Yusupova', phone: '977771122', seats: [{ seatId: 'C-8', category: 'child' }] },
  })
  assert.equal(other.status, 201)
  assert.equal(other.data.totalUzs, 60_000, 'evening session: child pays full price')
})

test('booking validation and past sessions are rejected', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-16', time: '10:00', movieId: 'fakerlar' })

  const badPhone = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING, phone: '123' },
  })
  assert.equal(badPhone.status, 422)
  assert.ok(badPhone.data.fields.phone)

  const badSeat = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING, seats: [{ seatId: 'Z-99', category: 'adult' }] },
  })
  assert.equal(badSeat.status, 422)

  const badCategory = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING, seats: [{ seatId: 'A-1', category: 'vip' }] },
  })
  assert.equal(badCategory.status, 422)

  const tooMany = await app.call('/api/bookings', {
    method: 'POST',
    body: {
      sessionId: session.id,
      ...BOOKING,
      seats: Array.from({ length: 11 }, (_, i) => ({ seatId: `A-${(i % 16) + 1}`, category: 'adult' })),
    },
  })
  assert.equal(tooMany.status, 422)

  const duplicateSeat = await app.call('/api/bookings', {
    method: 'POST',
    body: {
      sessionId: session.id,
      ...BOOKING,
      seats: [
        { seatId: 'A-1', category: 'adult' },
        { seatId: 'A-1', category: 'child' },
      ],
    },
  })
  assert.equal(duplicateSeat.status, 422)

  const noSeats = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING, seats: [] },
  })
  assert.equal(noSeats.status, 422)

  const missingSession = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: 's-nope', ...BOOKING },
  })
  assert.equal(missingSession.status, 404)

  // At 10:00 the 10:00 session has started.
  app.clock.value = new Date(2026, 11, 16, 10, 0, 0)
  const started = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, ...BOOKING },
  })
  assert.equal(started.status, 409)
  assert.equal(started.data.error, 'session_started')
})

/* ==========================================================================
   Payments configuration & webhook
   ========================================================================== */

test('UZS is converted to Stripe minor units (tiyin)', () => {
  assert.equal(toStripeAmount(40_000), 4_000_000)
  assert.equal(toStripeAmount(60_000), 6_000_000)
  assert.equal(toStripeAmount(0), 0)
})

test('payment provider selection', () => {
  assert.equal(paymentConfig({}).provider, 'demo')
  assert.equal(paymentConfig({ STRIPE_SECRET_KEY: 'sk_test_123', PAYMENT_PROVIDER: 'stripe' }).provider, 'stripe')
  assert.equal(paymentConfig({ STRIPE_SECRET_KEY: 'pk_test_123', PAYMENT_PROVIDER: 'stripe' }).provider, 'demo')
  assert.equal(paymentConfig({ STRIPE_SECRET_KEY: 'sk_test_123' }).provider, 'demo', 'Stripe is opt-in')
  assert.equal(paymentConfig({ STRIPE_SECRET_KEY: 'sk_test_123', PAYMENT_PROVIDER: 'stripe' }).stripeReady, true)
})

test('signed Stripe webhook marks a pending booking paid; unsigned is rejected', async (t) => {
  const app = await startApp({
    env: { STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_WEBHOOK_SECRET: 'whsec_test_secret' },
  })
  t.after(() => app.close())
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-18', time: '15:30', movieId: 'zhenshchina-v-chernom' })

  const created = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: session.id, name: 'Aziz Rahimov', phone: '901112233', seats: [{ seatId: 'D-4', category: 'adult' }] },
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.provider, 'demo', 'no PAYMENT_PROVIDER=stripe → demo booking even if a key exists')
  const reference = created.data.reference

  // Unsigned / forged webhook.
  const forged = await app.call('/api/stripe/webhook', {
    method: 'POST',
    body: '{"type":"checkout.session.completed"}',
    headers: { 'stripe-signature': 't=1,v1=deadbeef' },
  })
  assert.equal(forged.status, 400)
  const stillPending = await app.call(`/api/bookings/${reference}`)
  assert.equal(stillPending.data.status, 'pending')

  // Properly signed event (Stripe's own test-header generator, local crypto only).
  const stripe = new Stripe('sk_test_fake')
  const payload = JSON.stringify({
    id: 'evt_test_1',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_123',
        object: 'checkout.session',
        client_reference_id: reference,
        metadata: { reference },
        payment_status: 'paid',
      },
    },
  })
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test_secret' })
  const accepted = await app.call('/api/stripe/webhook', {
    method: 'POST',
    body: payload,
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.data.received, true)

  const paid = await app.call(`/api/bookings/${reference}`)
  assert.equal(paid.data.status, 'paid')
})

/* ==========================================================================
   Admin API
   ========================================================================== */

test('admin endpoints require the signed cookie', async (t) => {
  const app = await startApp()
  t.after(() => app.close())

  assert.equal((await app.call('/api/admin/overview')).status, 401)
  assert.equal((await app.call('/api/admin/programme')).status, 401)
  assert.equal((await app.call('/api/admin/bookings')).status, 401)
  assert.equal(
    (await app.call('/api/admin/sessions', { method: 'POST', body: {} })).status,
    401,
  )

  const wrong = await app.call('/api/admin/login', { method: 'POST', body: { password: 'nope' } })
  assert.equal(wrong.status, 401)
  assert.equal(wrong.data.error, 'invalid_password')

  // A forged cookie is rejected.
  const forged = await app.call('/api/admin/me', { cookie: 'tomaris_admin=9999999999999.abc.forged' })
  assert.equal(forged.status, 401)

  const cookie = await app.login()
  assert.ok(cookie && cookie.startsWith('tomaris_admin='))
  assert.equal((await app.call('/api/admin/me', { cookie })).status, 200)

  const logout = await app.call('/api/admin/logout', { method: 'POST', cookie })
  assert.equal(logout.status, 200)
  assert.match(logout.headers.get('set-cookie') ?? '', /Max-Age=0/)
})

test('admin overview reflects real paid bookings', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const cookie = await app.login()
  const day = await programme(app)
  const session = findSession(day, { date: '2026-12-16', time: '19:10', movieId: 'prizrachnyy-soldat' })

  const created = await app.call('/api/bookings', {
    method: 'POST',
    body: {
      sessionId: session.id,
      name: 'Aziz Rahimov',
      phone: '901112233',
      seats: [
        { seatId: 'E-1', category: 'adult' },
        { seatId: 'E-2', category: 'adult' },
      ],
    },
  })
  assert.equal(created.data.totalUzs, 120_000)
  await app.call(`/api/bookings/${created.data.reference}/demo-pay`, { method: 'POST' })

  const overview = await app.call('/api/admin/overview', { cookie })
  assert.equal(overview.status, 200)
  assert.equal(overview.data.today, '2026-12-16')
  assert.deepEqual(overview.data.stats.today, { tickets: 2, revenueUzs: 120_000, bookings: 1 })
  assert.deepEqual(overview.data.stats.week, { tickets: 2, revenueUzs: 120_000, bookings: 1 })
  assert.equal(overview.data.stats.activeHolds, 0)
  assert.equal(overview.data.stats.sessionsToday, 7)
  assert.equal(overview.data.series.length, 7)
  assert.equal(overview.data.series[0].revenueUzs, 120_000)

  const evening = overview.data.sessionsToday.find((s) => s.time === '19:10')
  assert.equal(evening.seatsSold, 2)
  assert.equal(evening.revenueUzs, 120_000)
  assert.equal(overview.data.recent[0].reference, created.data.reference)
  assert.equal(overview.data.recent[0].status, 'paid')

  const bookings = await app.call('/api/admin/bookings?status=paid', { cookie })
  assert.equal(bookings.data.bookings.length, 1)
  const pendingOnly = await app.call('/api/admin/bookings?status=pending', { cookie })
  assert.equal(pendingOnly.data.bookings.length, 0)

  // Paid booking cannot be cancelled from the admin list.
  const cancelPaid = await app.call(`/api/admin/bookings/${created.data.reference}/cancel`, {
    method: 'POST',
    cookie,
  })
  assert.equal(cancelPaid.status, 409)
})

test('admin session clash rules, edit and delete', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const cookie = await app.login()
  const day = await programme(app)
  const show = findSession(day, { date: '2026-12-16', time: '10:00', movieId: 'fakerlar' })

  // Same film, same time, same day.
  const duplicate = await app.call('/api/admin/sessions', {
    method: 'POST',
    cookie,
    body: { movieId: 'fakerlar', date: '2026-12-16', time: '10:00', priceUzs: 40000, format: '2D', hall: '1' },
  })
  assert.equal(duplicate.status, 422)
  assert.equal(duplicate.data.issues[0].field, 'time')

  // 10:30 + 95 min overlaps the 10:00 film and the 11:50 film in hall 1.
  const overlap = await app.call('/api/admin/sessions', {
    method: 'POST',
    cookie,
    body: { movieId: 'prizrachnyy-soldat', date: '2026-12-16', time: '10:30', priceUzs: 50000, format: '2D', hall: '1' },
  })
  assert.equal(overlap.status, 422)
  assert.equal(overlap.data.issues[0].field, 'hall')

  // Past date, far future, bad price, bad time, run past midnight.
  for (const [body, field] of [
    [{ movieId: 'fakerlar', date: '2026-12-15', time: '09:00', priceUzs: 40000, format: '2D', hall: '2' }, 'date'],
    [{ movieId: 'fakerlar', date: '2027-03-01', time: '09:00', priceUzs: 40000, format: '2D', hall: '2' }, 'date'],
    [{ movieId: 'fakerlar', date: '2026-12-16', time: '09:00', priceUzs: -5, format: '2D', hall: '2' }, 'priceUzs'],
    [{ movieId: 'fakerlar', date: '2026-12-16', time: '25:00', priceUzs: 40000, format: '2D', hall: '2' }, 'time'],
    [{ movieId: 'fakerlar', date: '2026-12-16', time: '23:30', priceUzs: 40000, format: '2D', hall: '2' }, 'time'],
    [{ movieId: 'nope', date: '2026-12-16', time: '09:00', priceUzs: 40000, format: '2D', hall: '2' }, 'movieId'],
    [{ movieId: 'fakerlar', date: '2026-12-16', time: '09:00', priceUzs: 40000, format: '2D', hall: 'bad hall!' }, 'hall'],
  ]) {
    const response = await app.call('/api/admin/sessions', { method: 'POST', cookie, body })
    assert.equal(response.status, 422, JSON.stringify(body))
    assert.ok(
      response.data.issues.some((issue) => issue.field === field),
      `expected issue on ${field} for ${JSON.stringify(body)}, got ${JSON.stringify(response.data.issues)}`,
    )
  }

  // Valid: 22:20 + 95 min ends at 23:55, after the last show (20:45 + 95 = 22:20).
  const added = await app.call('/api/admin/sessions', {
    method: 'POST',
    cookie,
    body: { movieId: 'prizrachnyy-soldat', date: '2026-12-16', time: '22:20', priceUzs: 45000, format: '2D', hall: '1' },
  })
  assert.equal(added.status, 201)
  assert.equal(added.data.time, '22:20')
  const newId = added.data.id

  const todayAfter = await programme(app)
  assert.equal(todayAfter.sessions.filter((s) => s.date === '2026-12-16').length, 8)

  // Edit: moving to 10:30 clashes; 22:25 ends exactly at midnight and is fine.
  const clashEdit = await app.call(`/api/admin/sessions/${newId}`, {
    method: 'PUT',
    cookie,
    body: { time: '10:30' },
  })
  assert.equal(clashEdit.status, 422)
  const okEdit = await app.call(`/api/admin/sessions/${newId}`, {
    method: 'PUT',
    cookie,
    body: { time: '22:25', priceUzs: 42000 },
  })
  assert.equal(okEdit.status, 200)
  assert.equal(okEdit.data.time, '22:25')
  assert.equal(okEdit.data.priceUzs, 42000)

  // Deleting an empty session works; deleting one with a paid booking does not.
  const paidSessionDeleted = await app.call(`/api/admin/sessions/${show.id}`, { method: 'DELETE', cookie })
  assert.equal(paidSessionDeleted.status, 200)

  const other = (await programme(app)).sessions.find((s) => s.date === '2026-12-18' && s.time === '10:00')
  const booking = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: other.id, ...BOOKING },
  })
  await app.call(`/api/bookings/${booking.data.reference}/demo-pay`, { method: 'POST' })
  const blocked = await app.call(`/api/admin/sessions/${other.id}`, { method: 'DELETE', cookie })
  assert.equal(blocked.status, 409)
  assert.equal(blocked.data.error, 'has_paid_bookings')

  // A session whose only bookings are cancelled holds can be deleted.
  const cancelledOnly = (await programme(app)).sessions.find((s) => s.date === '2026-12-19' && s.time === '10:00')
  const held = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: cancelledOnly.id, ...BOOKING },
  })
  await app.call(`/api/bookings/${held.data.reference}/cancel`, { method: 'POST' })
  const deletedWithHistory = await app.call(`/api/admin/sessions/${cancelledOnly.id}`, { method: 'DELETE', cookie })
  assert.equal(deletedWithHistory.status, 200)
  const afterDelete = await programme(app)
  assert.equal(afterDelete.sessions.some((s) => s.id === cancelledOnly.id), false)

  // Sessions carry sold counts for the admin planner. 49 − the one staff deleted.
  const adminProgramme = await app.call('/api/admin/programme', { cookie })
  assert.equal(adminProgramme.status, 200)
  assert.equal(adminProgramme.data.counts[other.id].seatsSold, 3)
  assert.equal(adminProgramme.data.counts[other.id].revenueUzs, 80_000)
  assert.equal(adminProgramme.data.sessions.length, 48)
})

test('admin films: add, edit, archive (with guards)', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const cookie = await app.login()

  const invalid = await app.call('/api/admin/films', {
    method: 'POST',
    cookie,
    body: { title: '', genres: [], ageRating: '99+', durationMin: 5, posterFrom: 'red', posterTo: '#fff' },
  })
  assert.equal(invalid.status, 422)
  const fields = new Set(invalid.data.issues.map((issue) => issue.field))
  for (const field of ['title', 'genres', 'ageRating', 'durationMin', 'posterFrom', 'posterTo']) {
    assert.ok(fields.has(field), `expected issue for ${field}`)
  }

  const created = await app.call('/api/admin/films', {
    method: 'POST',
    cookie,
    body: {
      title: 'Kuzgi yomgʻir',
      genres: ['Drama'],
      ageRating: '12+',
      durationMin: 100,
      posterFrom: '#123456',
      posterTo: '#0a0a0a',
    },
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.id, 'kuzgi-yomgir')
  assert.equal(created.data.minGroupSize, 1)
  assert.equal(created.data.active, true)

  const edited = await app.call(`/api/admin/films/${created.data.id}`, {
    method: 'PUT',
    cookie,
    body: { title: 'Kuzgi yomgʻir (2-qism)', genres: ['Drama', 'Komediya'], director: 'Ali Valiyev' },
  })
  assert.equal(edited.status, 200)
  assert.equal(edited.data.title, 'Kuzgi yomgʻir (2-qism)')
  assert.equal(edited.data.director, 'Ali Valiyev')

  // 08:00 + 100 min = 09:40, clear of the 10:00 seed.
  const session = await app.call('/api/admin/sessions', {
    method: 'POST',
    cookie,
    body: { movieId: created.data.id, date: '2026-12-18', time: '08:00', priceUzs: 35000, format: '2D', hall: '1' },
  })
  assert.equal(session.status, 201)

  const publicData = await programme(app)
  assert.ok(publicData.films.some((f) => f.id === created.data.id))
  assert.equal(publicData.sessions.filter((s) => s.movieId === created.data.id).length, 1)

  // A film with scheduled sessions cannot be archived.
  const blocked = await app.call(`/api/admin/films/${created.data.id}`, { method: 'DELETE', cookie })
  assert.equal(blocked.status, 409)
  assert.equal(blocked.data.error, 'has_sessions')

  await app.call(`/api/admin/sessions/${session.data.id}`, { method: 'DELETE', cookie })
  const archived = await app.call(`/api/admin/films/${created.data.id}`, { method: 'DELETE', cookie })
  assert.equal(archived.status, 200)

  // Archived: hidden from the public programme, still visible to admin as inactive.
  const afterArchive = await programme(app)
  assert.equal(afterArchive.films.some((f) => f.id === created.data.id), false)

  const adminProgramme = await app.call('/api/admin/programme', { cookie })
  const inAdmin = adminProgramme.data.films.find((f) => f.id === created.data.id)
  assert.equal(inAdmin.active, false)

  // Editing an archived film keeps it archived.
  const stillArchived = await app.call(`/api/admin/films/${created.data.id}`, {
    method: 'PUT',
    cookie,
    body: { director: 'Boshqa rejissyor' },
  })
  assert.equal(stillArchived.data.active, false)

  // An archived film cannot receive new sessions.
  const rejected = await app.call('/api/admin/sessions', {
    method: 'POST',
    cookie,
    body: { movieId: created.data.id, date: '2026-12-18', time: '08:00', priceUzs: 35000, format: '2D', hall: '1' },
  })
  assert.equal(rejected.status, 422)
})

test('admin reset restores the printed template and keeps paid bookings', async (t) => {
  const app = await startApp()
  t.after(() => app.close())
  const cookie = await app.login()
  const day = await programme(app)
  const show = findSession(day, { date: '2026-12-16', time: '10:00', movieId: 'fakerlar' })
  const paidSession = findSession(day, { date: '2026-12-17', time: '19:10', movieId: 'prizrachnyy-soldat' })

  const paid = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: paidSession.id, ...BOOKING },
  })
  await app.call(`/api/bookings/${paid.data.reference}/demo-pay`, { method: 'POST' })

  // A live hold and a staff edit that will be wiped by the reset.
  const held = await app.call('/api/bookings', {
    method: 'POST',
    body: { sessionId: show.id, name: 'Hold Person', phone: '901234500', seats: [{ seatId: 'B-2', category: 'adult' }] },
  })
  assert.equal(held.status, 201)
  await app.call(`/api/admin/sessions/${show.id}`, { method: 'PUT', cookie, body: { priceUzs: 99000 } })

  const reset = await app.call('/api/admin/reset', { method: 'POST', cookie })
  assert.equal(reset.status, 200)

  const after = await programme(app)
  assert.equal(after.sessions.length, 49)
  const restored = findSession(after, { date: '2026-12-16', time: '10:00', movieId: 'fakerlar' })
  assert.equal(restored.priceUzs, 40_000, 'template price restored')

  // Holds are cleared with the reset; the paid booking stays intact with its seats.
  const heldAfter = await app.call(`/api/bookings/${held.data.reference}`)
  assert.equal(heldAfter.status, 404)
  const paidAfter = await app.call(`/api/bookings/${paid.data.reference}`)
  assert.equal(paidAfter.data.status, 'paid')
  assert.equal(paidAfter.data.seats.length, 3)
  assert.ok(findSession(after, { date: '2026-12-17', time: '19:10', movieId: 'prizrachnyy-soldat' }))
})

test('unknown API routes and malformed JSON return JSON errors', async (t) => {
  const app = await startApp()
  t.after(() => app.close())

  const missing = await app.call('/api/does-not-exist')
  assert.equal(missing.status, 404)
  assert.equal(missing.data.error, 'not_found')

  const malformed = await app.call('/api/bookings', {
    method: 'POST',
    body: '{"sessionId":',
    headers: { 'content-type': 'application/json' },
  })
  assert.equal(malformed.status, 400)
  assert.equal(malformed.data.error, 'bad_json')
})
