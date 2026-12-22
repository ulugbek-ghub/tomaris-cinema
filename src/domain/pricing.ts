import type { AgeCategory, SeatId, Showtime, TimeOfDay } from './types'

/**
 * A session starting at or after this hour is an evening session.
 * Evening sessions sell at full price, withdrawing the 3-to-7 concession —
 * see `ticketPriceUzs`.
 */
export const EVENING_SHOW_START_HOUR = 18

/** Flat rate for a 3-to-7-year-old at a daytime session, in UZS. */
export const CHILD_TICKET_PRICE_UZS = 40_000

/**
 * A child under 3 never pays.
 *
 * Not a daytime concession — an infant costs the same at 20:50 as at 10:30.
 * The 18:00 rule withdraws the *child* discount, not the exemption for infants.
 */
export const INFANT_TICKET_PRICE_UZS = 0

/** Minutes past midnight for an `HH:mm` session time. `10:30` -> `630`. */
export function minutesOfDay(time: TimeOfDay): number {
  const [hours = '0', minutes = '0'] = time.split(':')
  return Number(hours) * 60 + Number(minutes)
}

/** True when the session starts at 18:00 or later. */
export function isEveningShow(time: TimeOfDay): boolean {
  return minutesOfDay(time) >= EVENING_SHOW_START_HOUR * 60
}
/**
 * Price of one ticket, in UZS.
 *
 * Rules, in order of precedence:
 *  1. Under 3 is always free, at any session. Infants are not a concession
 *     that closes at 18:00.
 *  2. Evening sessions (18:00 or later) charge the full base price, so the
 *     3-to-7 flat rate does not apply.
 *  3. Daytime: 3-to-7 pays the flat child rate, 8-and-over pays base.
 */
export function ticketPriceUzs(session: Showtime, category: AgeCategory): number {
  switch (category) {
    case 'under3':
      return INFANT_TICKET_PRICE_UZS
    case 'child':
      return isEveningShow(session.time) ? session.priceUzs : CHILD_TICKET_PRICE_UZS
    case 'adult':
      return session.priceUzs
  }
}

/** One seat in the basket, and who is sitting in it. */
export interface CartTicket {
  seatId: SeatId
  category: AgeCategory
}

/** A priced ticket, ready for the receipt. */
export interface CartLine extends CartTicket {
  unitPriceUzs: number
}

export interface CartSummary {
  lines: CartLine[]
  ticketCount: number
  totalUzs: number
  /** The same basket priced at full adult rate — the ceiling we discount from. */
  fullPriceUzs: number
  /** `fullPriceUzs - totalUzs`. Zero when no concession applies. */
  savedUzs: number
}

/** Prices a whole basket of seats. Pure: same input, same output. */
export function priceCart(session: Showtime, tickets: readonly CartTicket[]): CartSummary {
  const lines: CartLine[] = tickets.map((ticket) => ({
    ...ticket,
    unitPriceUzs: ticketPriceUzs(session, ticket.category),
  }))

  let totalUzs = 0
  for (const line of lines) totalUzs += line.unitPriceUzs

  const fullPriceUzs = session.priceUzs * lines.length

  return {
    lines,
    ticketCount: lines.length,
    totalUzs,
    fullPriceUzs,
    savedUzs: fullPriceUzs - totalUzs,
  }
}
