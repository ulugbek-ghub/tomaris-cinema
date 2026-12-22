import { toast } from 'sonner'

import { formatUzs } from '@/domain/format'
import type { CartSummary } from '@/domain/pricing'
import type { BookingVerdict } from '@/domain/booking'
import { MAX_SEATS_PER_BOOKING } from '@/domain/booking'
import { Button, IconButton } from '@/components/ui/button'

/**
 * The bar that follows you through seat selection. Slides up with the first
 * seat and slides away with the last. Kept compact on phones: the total never
 * wraps, and clearing is an icon so the primary action keeps its width.
 */
export function BookingActionBar({
  summary,
  verdict,
  hasGroupMinimum,
  onProceed,
  onClear,
}: {
  summary: CartSummary
  verdict: BookingVerdict
  hasGroupMinimum: boolean
  onProceed: () => void
  onClear: () => void
}) {
  const isVisible = summary.ticketCount > 0

  const handleProceed = () => {
    if (verdict.reason === 'group-size') {
      toast.error('Guruh seansi', {
        description: `Bu seans uchun kamida ${verdict.missing} ta bilet kerak. Yana ${verdict.missing} ta oʻrin tanlang.`,
      })
      return
    }
    if (verdict.reason === 'over-limit') {
      toast.error('Summa chegarasi', {
        description: 'Bu bandlashning summasi qabul qilinadigan chegaradan oʻtdi. Kassaga murojaat qiling.',
      })
      return
    }
    onProceed()
  }

  return (
    <div
      aria-hidden={!isVisible}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-[var(--ease-out-expo)] sm:px-6 sm:pb-6 ${
        isVisible ? 'translate-y-0 opacity-100' : 'translate-y-[130%] opacity-0'
      }`}
    >
      <div
        className={`glass glass-edge pointer-events-auto mx-auto flex max-w-2xl items-center gap-2.5 rounded-[var(--radius-glass)] px-3 py-2.5 sm:gap-4 sm:px-5 sm:py-3 ${
          isVisible ? '' : 'invisible'
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[11px] leading-none font-medium whitespace-nowrap text-ink-faint">
            {summary.ticketCount} / {MAX_SEATS_PER_BOOKING} bilet
            {summary.savedUzs > 0 ? (
              <span className="ml-2 font-mono font-semibold text-success">−{formatUzs(summary.savedUzs)}</span>
            ) : null}
          </span>
          <span className="font-display text-lg leading-none font-bold whitespace-nowrap text-ink tabular sm:text-xl">
            {formatUzs(summary.totalUzs)}
          </span>
        </div>

        <IconButton onClick={onClear} aria-label="Tanlovni tozalash" className="shrink-0">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" aria-hidden="true">
            <path
              d="M4.5 6h11M8 6V4.2h4V6m-6 0 .7 9.3h6.6L14 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </IconButton>

        <Button
          variant="primary"
          size="md"
          onClick={handleProceed}
          className={`shrink-0 whitespace-nowrap px-4 sm:px-5 ${verdict.ok ? '' : 'opacity-70'}`}
        >
          {verdict.reason === 'group-size'
            ? `Yana ${verdict.missing} ta`
            : verdict.reason === 'over-limit'
              ? 'Chegara'
              : 'Davom etish'}
        </Button>
      </div>

      {hasGroupMinimum && !verdict.ok && isVisible ? (
        <p className="mx-auto mt-2 max-w-2xl rounded-xl bg-warning/10 px-3 py-1.5 text-center text-[11px] leading-snug text-warning">
          Bu seans guruh seansi — kamida {verdict.missing} ta bilet kerak.
        </p>
      ) : null}
    </div>
  )
}
