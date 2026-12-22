/**
 * Server-side mirror of the ticket rules.
 *
 * The client has the same rules in `src/domain/pricing.ts` so the UI can price
 * a basket while the customer is still picking seats. This copy is the one that
 * decides what is actually charged: a price sent by a browser is never trusted.
 */

export const MAX_SEATS_PER_BOOKING = 10
export const MAX_BOOKABLE_TOTAL_UZS = 10_000_000
export const EVENING_START_HOUR = 18
export const CHILD_TICKET_PRICE_UZS = 40_000

export const AGE_CATEGORIES = ['under3', 'child', 'adult']

export const HALL = { rows: ['A', 'B', 'C', 'D', 'E'], seatsPerRow: 16 }

const SEAT_RE = /^[A-E]-(1[0-6]|[1-9])$/

export function isEvening(time) {
  const [h = '0'] = String(time).split(':')
  return Number(h) >= EVENING_START_HOUR
}

export function ticketPriceUzs(session, category) {
  switch (category) {
    case 'under3':
      return 0
    case 'child':
      return isEvening(session.time) ? session.priceUzs : CHILD_TICKET_PRICE_UZS
    case 'adult':
      return session.priceUzs
    default:
      throw new Error(`unknown category: ${category}`)
  }
}

export function isSeatId(value) {
  return typeof value === 'string' && SEAT_RE.test(value)
}

export function totalSeats() {
  return HALL.rows.length * HALL.seatsPerRow
}

const PHONE_RE = /^\+998\d{9}$/
const OPERATORS = ['90', '91', '93', '94', '95', '97', '98', '99']

/** Mirrors `UzbekistanPhoneSchema` on the client. Returns normalised phone or null. */
export function normalisePhone(raw) {
  if (typeof raw !== 'string') return null
  const digits = raw.replace(/\D/g, '')
  let phone
  if (digits.startsWith('998')) phone = `+${digits}`
  else if (digits.startsWith('8') && digits.length === 10) phone = `+998${digits.slice(1)}`
  else if (digits.length === 9) phone = `+998${digits}`
  else return null
  if (!PHONE_RE.test(phone)) return null
  if (!OPERATORS.includes(phone.slice(4, 6))) return null
  return phone
}

export function normaliseName(raw) {
  if (typeof raw !== 'string') return null
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length < 3 || name.length > 60) return null
  if (/\d/.test(name)) return null
  return name
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function isValidTime(value) {
  return typeof value === 'string' && TIME_RE.test(value)
}

export function isValidDate(value) {
  return typeof value === 'string' && DATE_RE.test(value)
}
