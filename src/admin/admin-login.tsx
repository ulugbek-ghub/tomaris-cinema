import { useState, type FormEvent } from 'react'

import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/layout/brand'
import { ADMIN_INPUT } from './admin-ui'

/** Password gate for the admin panel. The cookie it sets is HttpOnly and signed by the server. */
export function AdminLogin({ onUnlock }: { onUnlock: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (password.length === 0) {
      setError('Parolni kiriting')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.admin.login(password)
      setPassword('')
      onUnlock()
    } catch (thrown) {
      setError(
        thrown instanceof ApiError
          ? thrown.code === 'invalid_password'
            ? 'Parol notoʻgʻri. Qayta urinib koʻring.'
            : thrown.message
          : 'Serverga ulanib boʻlmadi',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <a href="/" className="rounded-lg" aria-label="Toʻmaris Cinema — saytga qaytish">
          <Brand />
        </a>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] text-ink-faint uppercase">
          Admin
        </span>
      </div>

      <form
        onSubmit={submit}
        noValidate
        className="rounded-[var(--radius-glass)] border border-white/[0.09] bg-white/[0.04] p-5 shadow-2xl sm:p-6"
      >
        <h1 className="font-display text-xl font-semibold tracking-tight text-ink">Boshqaruv paneli</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          Repertuar, seanslar va bandlashlarni boshqarish uchun administrator parolini kiriting.
        </p>

        <div className="mt-5 flex flex-col gap-1.5">
          <label htmlFor="admin-password" className="text-xs font-medium text-ink-muted">
            Parol
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error !== null) setError(null)
            }}
            autoComplete="current-password"
            autoFocus
            aria-invalid={error !== null}
            aria-describedby={error !== null ? 'admin-password-error' : undefined}
            placeholder="••••••••"
            className={`${ADMIN_INPUT} h-11 ${
              error !== null ? 'border-destructive/60 shadow-[0_0_0_3px_oklch(0.63_0.21_25/0.12)]' : ''
            }`}
          />
          <span className="min-h-[1rem] text-[11px] leading-4">
            {error !== null ? (
              <span id="admin-password-error" role="alert" className="text-destructive">
                {error}
              </span>
            ) : null}
          </span>
        </div>

        <Button type="submit" variant="primary" size="lg" disabled={busy} className="mt-2 w-full">
          {busy ? 'Tekshirilmoqda…' : 'Kirish'}
        </Button>
      </form>

      <a href="/" className="mt-5 text-center text-xs text-ink-faint transition-colors hover:text-ink-muted">
        ← Mijozlar uchun saytga qaytish
      </a>
    </main>
  )
}
