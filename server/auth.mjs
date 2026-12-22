/**
 * Admin authentication.
 *
 * One shared staff password (ADMIN_PASSWORD) exchanged for an HMAC-signed,
 * HttpOnly cookie. The browser never sees the password again and JavaScript on
 * the page cannot read the cookie, so an XSS bug cannot lift the session.
 * Logout, server restart with a new ADMIN_SESSION_SECRET, or the 12-hour
 * expiry ends it.
 */
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto'

const COOKIE = 'tomaris_admin'
const TTL_MS = 12 * 60 * 60 * 1000

function secretOf(env) {
  return env.ADMIN_SESSION_SECRET || env.ADMIN_PASSWORD || 'tomaris-dev-session-secret'
}

function sign(payload, env) {
  return createHmac('sha256', secretOf(env)).update(payload).digest('base64url')
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  if (left.length !== right.length) {
    // Still burn a comparison of equal length so duration does not leak length.
    timingSafeEqual(left, Buffer.alloc(left.length))
    return false
  }
  return timingSafeEqual(left, right)
}

export function adminPassword(env = process.env) {
  // A development default so the app runs out of the box; production must set
  // its own password.
  if (env.ADMIN_PASSWORD) return env.ADMIN_PASSWORD
  if (env.NODE_ENV === 'production') return null
  return 'tomaris-admin'
}

export function checkPassword(candidate, env = process.env) {
  const expected = adminPassword(env)
  if (expected === null) return false
  if (typeof candidate !== 'string' || candidate.length === 0) return false
  return safeEqual(candidate, expected)
}

export function issueAdminCookie(env = process.env) {
  const expires = Date.now() + TTL_MS
  const nonce = randomBytes(8).toString('hex')
  const payload = `${expires}.${nonce}`
  const token = `${payload}.${sign(payload, env)}`
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(TTL_MS / 1000)}${
    env.COOKIE_SECURE === '1' ? '; Secure' : ''
  }`
}

export function clearAdminCookie(env = process.env) {
  return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${env.COOKIE_SECURE === '1' ? '; Secure' : ''}`
}

export function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return out
}

export function isAdminRequest(req, env = process.env) {
  const token = parseCookies(req.headers.cookie)[COOKIE]
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [expires, nonce, signature] = parts
  if (!/^\d+$/.test(expires) || Number(expires) < Date.now()) return false
  if (!nonce) return false
  return safeEqual(signature, sign(`${expires}.${nonce}`, env))
}

export function requireAdmin(req, res, next) {
  if (!isAdminRequest(req)) {
    res.status(401).json({ error: 'unauthorized', message: 'Admin sessiyasi kerak' })
    return
  }
  next()
}

/** Tiny fixed-window limiter; enough to slow password guessing. */
export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map()
  return function allow(key) {
    const now = Date.now()
    const entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k)
      }
      return true
    }
    entry.count += 1
    return entry.count <= limit
  }
}
