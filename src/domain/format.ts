import type { AgeCategory, IsoDate } from './types'

/**
 * `uz-UZ` is not a supported locale in most runtimes — `Intl` silently falls
 * back to English weekday names. Uzbek names are therefore spelled out here
 * rather than derived, so the date rail is actually in Uzbek.
 */
const WEEKDAYS_SHORT = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'] as const
const WEEKDAYS_FULL = [
  'Yakshanba',
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
] as const
const MONTHS_SHORT = [
  'yan',
  'fev',
  'mar',
  'apr',
  'may',
  'iyn',
  'iyl',
  'avg',
  'sen',
  'okt',
  'noy',
  'dek',
] as const

/**
 * Parses `YYYY-MM-DD` as local midnight. Avoids the UTC-shift off-by-one.
 *
 * Exported because date *availability* needs the same interpretation: a session
 * belongs to its own local calendar day, not to whichever side of UTC midnight
 * happens to contain it.
 */
export function parseIso(iso: IsoDate): Date {
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, day)
}

export function weekdayShort(iso: IsoDate): string {
  return WEEKDAYS_SHORT[parseIso(iso).getDay()] ?? ''
}

export function weekdayFull(iso: IsoDate): string {
  return WEEKDAYS_FULL[parseIso(iso).getDay()] ?? ''
}

export function dayOfMonth(iso: IsoDate): string {
  return String(parseIso(iso).getDate())
}

export function monthShort(iso: IsoDate): string {
  return MONTHS_SHORT[parseIso(iso).getMonth()] ?? ''
}

/** "1 oktyabr, chorshanba" — the long form used above the grid. */
export function longDate(iso: IsoDate): string {
  const date = parseIso(iso)
  const month = MONTHS_SHORT[date.getMonth()] ?? ''
  return `${date.getDate()} ${month}, ${weekdayFull(iso)}`
}

export function isToday(iso: IsoDate, now: Date = new Date()): boolean {
  return parseIso(iso).toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate()).toDateString()
}

/** Groups thousands with a non-breaking space: `40000` -> `40 000`. */
export function groupDigits(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** Money in UZS. Som is the currency; Uzbek Latin writes it `so'm`. */
export function formatUzs(amount: number): string {
  return `${groupDigits(amount)} soʻm`
}

/** The money figure without the currency, for large headline numbers. */
export function formatUzsAmount(amount: number): string {
  return groupDigits(amount)
}

export const AGE_CATEGORY_LABELS: Record<AgeCategory, { title: string; detail: string }> = {
  under3: { title: '3 yoshdan kichik', detail: 'Har doim bepul' },
  child: { title: '3–7 yosh', detail: 'Kunduzi yassi narx 40 000 soʻm' },
  adult: { title: '8 yoshdan katta', detail: 'Toʻliq narx' },
}

export const TIER_LABELS = {
  standard: 'Standart',
  comfort: 'Comfort',
  vip: 'VIP',
} as const

/** Uzbek ordinal for a ticket count: "1 bilet" / "2 bilet" / "5 bilet". */
export function ticketNoun(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod100 >= 11 && mod100 <= 14) return 'bilet'
  if (mod10 === 1) return 'bilet'
  return 'bilet'
}
/**
 * Formats a phone number for display while it is being typed:
 * `901234567` becomes `+998 90 123 45 67`.
 *
 * Deliberately tolerant — it accepts anything the customer might paste
 * (`998…`, `8…`, `+998…`) and keeps only the nine national digits.
 */
export function formatPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '')

  if (digits.startsWith('998')) digits = digits.slice(3)
  else if (digits.startsWith('8') && digits.length === 10) digits = digits.slice(1)

  digits = digits.slice(0, 9)
  if (digits.length === 0) return ''

  const groups = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)]

  return `+998 ${groups.filter(Boolean).join(' ')}`
}
