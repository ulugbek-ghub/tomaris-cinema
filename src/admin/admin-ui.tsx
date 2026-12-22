import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'

import type { BookingStatus } from '@/lib/api'

export const ADMIN_INPUT =
  'h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-ink outline-none transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-ink-faint focus:border-beam-500/50 focus:bg-white/[0.07] focus:shadow-[0_0_0_3px_oklch(0.79_0.155_72/0.14)] disabled:opacity-50'

export function AdminField({
  label,
  error,
  hint,
  className = '',
  children,
}: {
  label: string
  error?: string | undefined
  hint?: string
  className?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy =
    [error !== undefined ? errorId : null, hint !== undefined ? hintId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className={`mb-2.5 flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        ...(describedBy !== undefined ? { 'aria-describedby': describedBy } : {}),
      })}
      <span className="min-h-[0.95rem] text-[11px] leading-4">
        {error !== undefined ? (
          <span id={errorId} role="alert" className="text-destructive">
            {error}
          </span>
        ) : hint !== undefined ? (
          <span id={hintId} className="text-ink-faint">
            {hint}
          </span>
        ) : null}
      </span>
    </div>
  )
}

export function AdminSelect({
  className = '',
  ...props
}: ComponentPropsWithoutRef<'select'>) {
  return <select className={`${ADMIN_INPUT} cursor-pointer pr-8 ${className}`} {...props} />
}

export function Panel({
  title,
  actions,
  children,
  className = '',
}: {
  title?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl border border-white/[0.08] bg-white/[0.03] ${className}`}>
      {title !== undefined || actions !== undefined ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
          {title !== undefined ? (
            <h2 className="font-display text-sm font-semibold tracking-tight text-ink">{title}</h2>
          ) : (
            <span />
          )}
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  )
}

const STATUS_STYLE: Record<BookingStatus, { label: string; className: string }> = {
  paid: { label: 'Toʻlangan', className: 'border-success/35 bg-success/10 text-success' },
  pending: { label: 'Kutilmoqda', className: 'border-warning/35 bg-warning/10 text-warning' },
  expired: { label: 'Muddati tugagan', className: 'border-white/10 bg-white/[0.04] text-ink-faint' },
  cancelled: { label: 'Bekor qilingan', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
}

export function StatusPill({ status }: { status: BookingStatus }) {
  const style = STATUS_STYLE[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold whitespace-nowrap ${style.className}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {style.label}
    </span>
  )
}

/** Two-click destructive action: no browser confirm dialog, no accidental taps. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  busy = false,
  className = '',
}: {
  label: string
  confirmLabel: string
  onConfirm: () => void
  busy?: boolean
  className?: string
}) {
  return (
    <ConfirmInner label={label} confirmLabel={confirmLabel} onConfirm={onConfirm} busy={busy} className={className} />
  )
}


function ConfirmInner({
  label,
  confirmLabel,
  onConfirm,
  busy,
  className,
}: {
  label: string
  confirmLabel: string
  onConfirm: () => void
  busy: boolean
  className: string
}) {
  const [armed, setArmed] = useState(false)

  if (!armed) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setArmed(true)}
        onBlur={() => setArmed(false)}
        className={`inline-flex h-8 items-center rounded-full border border-white/10 px-3 text-xs font-semibold text-ink-muted transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40 ${className}`}
      >
        {label}
      </button>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className="inline-flex h-8 items-center rounded-full bg-destructive px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
      >
        {busy ? '…' : confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="inline-flex h-8 items-center rounded-full px-2.5 text-xs font-semibold text-ink-muted hover:bg-white/[0.06] hover:text-ink"
      >
        Yoʻq
      </button>
    </span>
  )
}
