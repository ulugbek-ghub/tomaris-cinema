/** Client-side mirrors of the server's checkout rules (the server still enforces them). */

export function validateName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length < 3) return 'Ism kamida 3 ta belgidan iborat boʻlishi kerak'
  if (name.length > 60) return 'Ism juda uzun'
  if (/\d/.test(name)) return 'Ismda raqam boʻlmaydi'
  return null
}

const OPERATORS = ['90', '91', '93', '94', '95', '97', '98', '99']

export function validatePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  let national: string | null = null
  if (digits.startsWith('998')) national = digits.slice(3)
  else if (digits.startsWith('8') && digits.length === 11) national = digits.slice(1)
  else if (digits.length === 9) national = digits
  if (national === null || national.length !== 9) return 'Telefon +998 XX XXX XX XX koʻrinishida boʻlishi kerak'
  if (!OPERATORS.includes(national.slice(0, 2))) {
    return 'Operator kodi notoʻgʻri. 90 / 91 / 93 / 94 / 95 / 97 / 98 / 99 dan biri boʻlishi kerak'
  }
  return null
}
