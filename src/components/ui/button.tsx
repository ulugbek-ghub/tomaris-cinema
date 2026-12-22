import type { ComponentPropsWithoutRef } from 'react'

/**
 * One button, three explicit variants. Variants are a union rather than
 * booleans so a caller can never pass `quiet glass` and get an undefined
 * combination at runtime.
 */

export type ButtonVariant = 'primary' | 'glass' | 'quiet'
export type ButtonSize = 'sm' | 'md' | 'lg'

const PRESSABLE =
  'transition-[transform,background-color,border-color,box-shadow,color] duration-150 ' +
  'ease-[var(--ease-out-expo)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 select-none'

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-beam-500 text-abyss shadow-[0_8px_24px_-8px_oklch(0.79_0.155_72/0.7),inset_0_1px_0_oklch(100%_0_0/0.35)] ' +
    'hover:bg-beam-300',
  glass:
    'glass glass-edge text-ink hover:bg-white/[0.09] border border-white/10',
  quiet:
    'text-ink-muted hover:text-ink hover:bg-white/[0.06] border border-transparent',
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-sm',
}

export type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function Button({
  variant = 'glass',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`relative inline-flex items-center justify-center gap-2 rounded-full font-semibold ${PRESSABLE} ${VARIANT[variant]} ${SIZE[size]} ${className}`}
      {...props}
    />
  )
}

/** Square, icon-only affordance. Always needs an accessible label. */
export function IconButton({
  className = '',
  variant = 'quiet',
  type = 'button',
  ...props
}: ComponentPropsWithoutRef<'button'> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`inline-grid size-10 place-items-center rounded-full ${PRESSABLE} ${VARIANT[variant]} ${className}`}
      {...props}
    />
  )
}