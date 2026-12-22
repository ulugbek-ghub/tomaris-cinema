import { formatUzsAmount } from '@/domain/format'
import { isEveningShow } from '@/domain/pricing'
import type { ProgrammeSession } from '@/domain/types'

/**
 * One session on a film card. Time leads, price follows. A session that has
 * already started is shown but disabled — hiding it would make the day look
 * shorter than it is.
 */
export function ShowtimePill({
  session,
  onSelect,
}: {
  session: ProgrammeSession
  onSelect: () => void
}) {
  const evening = isEveningShow(session.time)
  const started = session.bookable === false

  return (
    <button
      type="button"
      disabled={started}
      onClick={onSelect}
      data-showtime-id={session.id}
      data-evening={evening ? 'true' : 'false'}
      aria-label={
        started
          ? `${session.time} seansi allaqachon boshlangan`
          : `${session.time} seansini tanlang, ${formatUzsAmount(session.priceUzs)} soʻm${
              evening ? ', kechki seans — 3–7 yosh uchun toʻliq narx' : ''
            }`
      }
      className={`group relative flex min-h-12 flex-1 basis-[6.3rem] flex-col items-start justify-center gap-1 rounded-xl border px-3 py-2 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[var(--ease-out-expo)] ${
        started
          ? 'cursor-not-allowed border-white/[0.05] bg-white/[0.015] opacity-60'
          : 'border-white/10 bg-white/[0.04] hover:border-beam-500/40 hover:bg-beam-500/10 active:scale-[0.97]'
      }`}
    >
      <span className="flex w-full items-center justify-between gap-1.5">
        <span
          className={`font-mono text-[15px] leading-none font-semibold tabular ${
            started ? 'text-ink-faint line-through' : 'text-ink'
          }`}
        >
          {session.time}
        </span>
        {evening && !started ? (
          <span aria-hidden="true" data-evening-dot className="size-1.5 shrink-0 rounded-full bg-beam-500" />
        ) : started ? (
          <span className="text-[9px] font-semibold tracking-wide text-ink-faint uppercase">boshlangan</span>
        ) : null}
      </span>

      <span className="font-mono text-[11px] leading-none font-medium tabular text-ink-muted group-hover:text-beam-100">
        {formatUzsAmount(session.priceUzs)} soʻm
      </span>
    </button>
  )
}
