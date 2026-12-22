import { addDaysIso, parseIso, toIsoDate } from './date-utils'

export { addDaysIso, parseIso, toIsoDate }

/** Today's calendar day in the viewer's local timezone. */
export function localToday(now: Date = new Date()): string {
  return toIsoDate(now)
}

/** Local calendar day of a server timestamp (ISO instant). */
export function localDayOf(isoInstant: string): string {
  return toIsoDate(new Date(isoInstant))
}

export type DayStatus = 'past' | 'today' | 'available'

export function dayStatus(iso: string, today: string): DayStatus {
  if (iso < today) return 'past'
  if (iso === today) return 'today'
  return 'available'
}

/** "dekabr" in full, for headings like "16 dekabr". */
const MONTHS_FULL = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
] as const

export function monthFull(iso: string): string {
  return MONTHS_FULL[parseIso(iso).getMonth()] ?? ''
}

/** "16 dekabr" */
export function dayMonth(iso: string): string {
  return `${parseIso(iso).getDate()} ${monthFull(iso)}`
}

/** "16 dekabr, chorshanba" */
export function dayMonthWeekday(iso: string): string {
  return `${dayMonth(iso)}, ${weekdayName(iso)}`
}

const WEEKDAYS_FULL = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'] as const

export function weekdayName(iso: string): string {
  return WEEKDAYS_FULL[parseIso(iso).getDay()] ?? ''
}

/** Minutes until an ISO instant; zero when past. */
export function minutesUntil(isoInstant: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(isoInstant).getTime() - now) / 60_000))
}

/** "12:05" countdown text from an ISO instant. */
export function countdown(isoInstant: string, now: number = Date.now()): string {
  const totalSeconds = Math.max(0, Math.floor((new Date(isoInstant).getTime() - now) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
