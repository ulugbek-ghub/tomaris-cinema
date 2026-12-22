import type { ReactNode } from 'react'

/**
 * What a screen shows when it has nothing to show.
 *
 * Used for genuine absence rather than for loading, so it states the reason and,
 * where there is one, offers the way out. A blank region under a heading
 * ("Bugungi seanslar" and then nothing) reads as a broken page; a sentence
 * reads as an answer.
 */
export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: {
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}) {
  const textClass = compact ? 'text-[13px]' : 'text-sm'

  return (
    <div
      data-empty-state
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] text-center ${
        compact ? 'gap-2 px-5 py-8' : 'gap-3 px-6 py-14'
      }`}
    >
      <p className={`font-display font-semibold text-ink ${compact ? 'text-base' : 'text-lg'}`}>{title}</p>
      <p className={`max-w-sm text-balance text-ink-muted ${textClass}`}>{description}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}