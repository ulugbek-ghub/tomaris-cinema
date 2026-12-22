import type { ComponentPropsWithoutRef, ReactNode } from 'react'

/**
 * Frosted panel. Compound so callers compose their own header and footer
 * rather than passing `hasHeader` / `hasFooter` booleans.
 *
 * Every glass surface re-blurs whatever sits behind it, so panels are used
 * sparingly — chrome, the cart bar and the checkout sheet, not every cell.
 */

export type GlassTone = 'default' | 'inset' | 'bright'

const TONE_CLASS: Record<GlassTone, string> = {
  default: 'bg-white/[0.045]',
  inset: 'bg-black/25 shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]',
  bright: 'bg-white/[0.08]',
}

function Root({ tone = 'default', className = '', ...props }: ComponentPropsWithoutRef<'div'> & { tone?: GlassTone }) {
  return (
    <div
      className={`glass glass-edge glass-grain rounded-[var(--radius-glass)] ${TONE_CLASS[tone]} ${className}`}
      {...props}
    />
  )
}

function Header({ className = '', ...props }: ComponentPropsWithoutRef<'header'>) {
  return <header className={`flex items-start justify-between gap-4 ${className}`} {...props} />
}

function Title({ className = '', ...props }: ComponentPropsWithoutRef<'h2'>) {
  return (
    <h2
      className={`font-display text-sm leading-tight font-semibold tracking-tight text-ink ${className}`}
      {...props}
    />
  )
}

function Body({ className = '', ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={`text-sm text-ink-muted ${className}`} {...props} />
}

function Footer({ className = '', ...props }: ComponentPropsWithoutRef<'footer'>) {
  return <footer className={`flex items-center justify-between gap-3 ${className}`} {...props} />
}

/** Label + value, the shape used throughout the seat map and checkout. */
function Stat({ label, value, tone = 'default' }: { label: ReactNode; value: ReactNode; tone?: 'default' | 'beam' }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] leading-none font-medium tracking-[0.08em] text-ink-faint uppercase">
        {label}
      </span>
      <span
        className={`font-mono text-sm leading-none font-bold tabular ${
          tone === 'beam' ? 'text-beam-300' : 'text-ink'
        }`}
      >
        {value}
      </span>
    </div>
  )
}

export const GlassPanel = Object.assign(Root, { Header, Title, Body, Footer, Stat })