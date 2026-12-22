import { useId, type ComponentPropsWithoutRef } from 'react'

/**
 * A labelled text field.
 *
 * The error is wired with `aria-describedby` and `aria-invalid` rather than
 * colour alone, and it occupies a reserved line so the layout does not jump
 * when validation fires.
 */

export type FieldTone = 'default' | 'invalid'

export function Field({
  label,
  error,
  hint,
  tone = 'default',
  className = '',
  ...props
}: ComponentPropsWithoutRef<'input'> & {
  label: string
  error?: string | undefined
  hint?: string
  tone?: FieldTone
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const isInvalid = tone === 'invalid'

  return (
    <div className={`mb-2 flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">
        {label}
      </label>

      <input
        id={id}
        aria-invalid={isInvalid}
        aria-describedby={[error !== undefined ? errorId : null, hint !== undefined ? hintId : null]
          .filter(Boolean)
          .join(' ') || undefined}
        className={`h-11 w-full rounded-xl border bg-white/[0.04] px-3.5 text-sm text-ink transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-out-expo)] outline-none placeholder:text-ink-faint focus:bg-white/[0.07] ${
          isInvalid
            ? 'border-destructive/60 shadow-[0_0_0_3px_oklch(0.63_0.21_25/0.12)]'
            : 'border-white/10 focus:border-beam-500/50 focus:shadow-[0_0_0_3px_oklch(0.79_0.155_72/0.14)]'
        }`}
        {...props}
      />

      {/* Reserved line: validation must not reflow the form under the cursor. */}
      <span className="min-h-[1rem] text-[11px] leading-4">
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