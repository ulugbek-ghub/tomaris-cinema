import type { CartTicket } from './pricing'
import type { AgeCategory, Seat, SeatId } from './types'

/** Ceiling on one booking. Below the hall's physical capacity, above any film's minimum. */
export const MAX_SEATS_PER_BOOKING = 10

/** What happened when a seat was tapped. Drives the tactile feedback. */
export type SeatToggleOutcome = 'selected' | 'deselected' | 'occupied' | 'limit-reached'

export interface SeatToggleResult {
  tickets: CartTicket[]
  outcome: SeatToggleOutcome
}

/**
 * Pure seat-selection reducer. Returns the next basket rather than mutating,
 * and reports the outcome so the UI can react without diffing state.
 *
 * A newly picked seat defaults to the `adult` band; the customer sets the
 * real age bands at checkout.
 */
export function toggleSeat(
  tickets: readonly CartTicket[],
  target: Seat,
  isAvailable: boolean,
): SeatToggleResult {
  const existing = tickets.findIndex((ticket) => ticket.seatId === target.id)

  if (existing !== -1) {
    return {
      tickets: tickets.filter((_, index) => index !== existing),
      outcome: 'deselected',
    }
  }

  if (!isAvailable) return { tickets: [...tickets], outcome: 'occupied' }

  if (tickets.length >= MAX_SEATS_PER_BOOKING) return { tickets: [...tickets], outcome: 'limit-reached' }

  return {
    tickets: [...tickets, { seatId: target.id, category: 'adult' satisfies AgeCategory }],
    outcome: 'selected',
  }
}

/**
 * Sets one seat's age band. Returns the original array when nothing changed,
 * so React can skip re-rendering untouched rows.
 */
export function assignAgeCategory(
  tickets: readonly CartTicket[],
  seatId: SeatId,
  category: AgeCategory,
): CartTicket[] {
  const index = tickets.findIndex((ticket) => ticket.seatId === seatId)
  if (index === -1 || tickets[index]?.category === category) return tickets as CartTicket[]
  return tickets.map((ticket) => (ticket.seatId === seatId ? { ...ticket, category } : ticket))
}

export interface GroupSizeVerdict {
  ok: boolean
  /** Tickets still needed to reach the film's minimum. Zero when `ok`. */
  missing: number
}

/**
 * Some sessions are group bookings — a premiere sells only to a full party.
 * Reports how far short the basket still is, so the UI can guide rather than
 * just refuse.
 */
export function groupSizeVerdict(
  ticketCount: number,
  film: { minGroupSize: number },
): GroupSizeVerdict {
  const missing = Math.max(0, film.minGroupSize - ticketCount)
  return { ok: missing === 0, missing }
}
/**
 * Ceiling on what one booking may be worth, in UZS.
 *
 * Ten tickets at the most expensive session in the house lands far below this;
 * the margin exists so a mispriced session surfaces as a blocked booking rather
 * than a silent nine-figure charge.
 *
 * This is a business rule and lives here, on numbers. It deliberately does not
 * live in the Zod checkout schema: comparing *formatted* money strings is
 * meaningless (`'1 000 000' < '120 000'` is true), so the check belongs where
 * the total is still a `number`.
 */
export const MAX_BOOKABLE_TOTAL_UZS = 10_000_000

export type BookingBlockReason = 'ok' | 'group-size' | 'over-limit'

export interface BookingVerdict {
  ok: boolean
  reason: BookingBlockReason
  /** Tickets still needed to reach the film's minimum. Zero unless blocked. */
  missing: number
}

/**
 * The single gate every booking passes through. Checks the basket is non-empty,
 * meets any group minimum, and stays under the value ceiling.
 */
export function bookingVerdict(
  ticketCount: number,
  totalUzs: number,
  film: { minGroupSize: number },
): BookingVerdict {
  if (ticketCount === 0) return { ok: false, reason: 'group-size', missing: Math.max(1, film.minGroupSize) }

  const size = groupSizeVerdict(ticketCount, film)
  if (!size.ok) return { ok: false, reason: 'group-size', missing: size.missing }

  if (totalUzs > MAX_BOOKABLE_TOTAL_UZS) return { ok: false, reason: 'over-limit', missing: 0 }

  return { ok: true, reason: 'ok', missing: 0 }
}
