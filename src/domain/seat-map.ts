import type { Seat } from './types'

/** Rows front to back. The back row is the premium one. */
export const ROW_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const

/** Seats per row: two blocks of six either side of a centre block of four. */
export const SEATS_PER_ROW = 16

/** Seat numbers after which an aisle runs down the hall. */
const AISLE_AFTER = [6, 10] as const

function tierForRowIndex(index: number): Seat['tier'] {
  if (index <= 1) return 'standard'
  if (index <= 3) return 'comfort'
  return 'vip'
}

function sideForSeatNumber(number: number): Seat['side'] {
  if (number <= 6) return 'left'
  if (number <= 10) return 'center'
  return 'right'
}

export interface SeatRow {
  letter: string
  tier: Seat['tier']
  seats: Seat[]
  aisleAfter: number[]
}

export interface SeatMapLayout {
  rows: SeatRow[]
}

/** Static hall geometry — built once, never stored. */
export function buildSeatMap(): SeatMapLayout {
  const rows = ROW_LETTERS.map((letter, rowIndex) => ({
    letter,
    tier: tierForRowIndex(rowIndex),
    aisleAfter: [...AISLE_AFTER],
    seats: Array.from({ length: SEATS_PER_ROW }, (_, i) => {
      const number = i + 1
      return {
        id: `${letter}-${number}`,
        row: letter,
        number,
        tier: tierForRowIndex(rowIndex),
        side: sideForSeatNumber(number),
      }
    }),
  }))

  return { rows }
}
