import { describe, expect, it } from 'vitest'

import { priceCart, ticketPriceUzs } from './pricing'
import { buildSeatMap, ROW_LETTERS, SEATS_PER_ROW } from './seat-map'
import { addDaysIso, dayMonthWeekday, parseIso, toIsoDate } from '@/lib/dates'
import type { Showtime } from './types'

const daytime: Showtime = { time: '10:00', priceUzs: 40_000 }
const evening: Showtime = { time: '20:45', priceUzs: 60_000 }

describe('ticket pricing', () => {
  it('charges adults the session price', () => {
    expect(ticketPriceUzs(daytime, 'adult')).toBe(40_000)
    expect(ticketPriceUzs(evening, 'adult')).toBe(60_000)
  })

  it('gives 3–7 year olds the flat daytime rate', () => {
    expect(ticketPriceUzs(daytime, 'child')).toBe(40_000)
    expect(ticketPriceUzs({ ...daytime, time: '17:59' }, 'child')).toBe(40_000)
  })

  it('charges 3–7 year olds full price from 18:00', () => {
    expect(ticketPriceUzs({ ...daytime, time: '18:00', priceUzs: 50_000 }, 'child')).toBe(50_000)
    expect(ticketPriceUzs({ ...daytime, time: '17:10', priceUzs: 50_000 }, 'child')).toBe(40_000)
    expect(ticketPriceUzs(evening, 'child')).toBe(60_000)
  })

  it('keeps under-3s free at every session', () => {
    expect(ticketPriceUzs(daytime, 'under3')).toBe(0)
    expect(ticketPriceUzs(evening, 'under3')).toBe(0)
  })

  it('prices a mixed basket and reports the saving', () => {
    const summary = priceCart(daytime, [
      { seatId: 'A-1', category: 'adult' },
      { seatId: 'A-2', category: 'child' },
      { seatId: 'A-3', category: 'under3' },
    ])
    expect(summary.ticketCount).toBe(3)
    expect(summary.totalUzs).toBe(80_000)
    expect(summary.fullPriceUzs).toBe(120_000)
    expect(summary.savedUzs).toBe(40_000)
  })

  it('does not discount an evening basket', () => {
    const summary = priceCart(evening, [
      { seatId: 'B-1', category: 'adult' },
      { seatId: 'B-2', category: 'child' },
    ])
    expect(summary.totalUzs).toBe(120_000)
    expect(summary.savedUzs).toBe(0)
  })
})

describe('hall geometry', () => {
  it('builds 5 rows of 16 seats with front rows standard and back rows VIP', () => {
    const { rows } = buildSeatMap()
    expect(rows.map((row) => row.letter)).toEqual([...ROW_LETTERS])
    expect(rows.every((row) => row.seats.length === SEATS_PER_ROW)).toBe(true)
    expect(rows[0]!.tier).toBe('standard')
    expect(rows[2]!.tier).toBe('comfort')
    expect(rows[4]!.tier).toBe('vip')
    expect(rows.flatMap((row) => row.seats)).toHaveLength(80)
    const first = rows[0]!.seats
    const last = rows[4]!.seats
    expect(first[0]!.id).toBe('A-1')
    expect(last[15]!.id).toBe('E-16')
    expect(first[0]!.side).toBe('left')
    expect(first[8]!.side).toBe('center')
    expect(first[15]!.side).toBe('right')
  })
})

describe('calendar helpers', () => {
  it('parses ISO days as local midnight (no UTC shift)', () => {
    const date = parseIso('2026-12-16')
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(11)
    expect(date.getDate()).toBe(16)
    expect(toIsoDate(date)).toBe('2026-12-16')
  })

  it('rolls over month boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('formats a day in Uzbek Latin', () => {
    expect(dayMonthWeekday('2026-12-16')).toBe('16 dekabr, chorshanba')
  })
})
