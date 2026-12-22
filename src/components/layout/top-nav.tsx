import { useState } from 'react'

import { useBookingStore } from '@/stores/booking-store'
import { useProgrammeStore } from '@/stores/programme-store'
import { Button, IconButton } from '@/components/ui/button'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Brand } from './brand'
import { DateRail } from './date-rail'
import { PricingLegend } from './pricing-legend'

/**
 * Sticky chrome: brand row + the week strip. On the seat map the week strip
 * is hidden so the hall gets the screen.
 */
export function TopNav({ onOpenTickets }: { onOpenTickets: () => void }) {
  const [infoOpen, setInfoOpen] = useState(false)
  const sessionId = useBookingStore((state) => state.sessionId)
  const cinema = useProgrammeStore((state) => state.data?.cinema)

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-abyss/85 backdrop-blur-xl">
        <div className="mx-auto flex h-13 max-w-7xl items-center gap-3 px-4 sm:h-14 sm:px-6 lg:px-8">
          <a
            href="/"
            className="shrink-0 rounded-lg"
            aria-label="Toʻmaris Cinema — asosiy sahifa"
            onClick={(event) => {
              // Let the app's own state decide: a full reload is only needed
              // when already home and inside a session.
              if (window.location.pathname === '/') {
                event.preventDefault()
                if (sessionId !== null) useBookingStore.getState().closeSession()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
          >
            <Brand />
          </a>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <IconButton
              onClick={() => setInfoOpen(true)}
              aria-label="Narxlar va maʼlumot"
              aria-haspopup="dialog"
              className="hidden sm:inline-grid"
            >
              <svg viewBox="0 0 20 20" className="size-4.5" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10 9v4.5M10 6.4v.4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </IconButton>

            {cinema ? (
              <a
                href={cinema.phoneHref}
                className="hidden items-center gap-1.5 rounded-full px-3 py-2 font-mono text-xs font-semibold text-ink-muted tabular transition-colors hover:bg-white/[0.06] hover:text-ink md:inline-flex"
              >
                <svg viewBox="0 0 20 20" className="size-3.5" fill="none" aria-hidden="true">
                  <path
                    d="M4.5 3.5h3l1.2 3-1.6 1.3a9 9 0 0 0 5.1 5.1l1.3-1.6 3 1.2v3a1 1 0 0 1-1.1 1A13.5 13.5 0 0 1 3.5 4.6a1 1 0 0 1 1-1.1Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                {cinema.phone}
              </a>
            ) : null}

            <Button variant="quiet" size="sm" onClick={onOpenTickets} className="h-10 gap-1.5 px-2.5 sm:px-3">
              <svg viewBox="0 0 20 20" className="size-4" fill="none" aria-hidden="true">
                <path
                  d="M3.5 6.5v7a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-11a1 1 0 0 0-1 1Zm3 2h5m-5 3h3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Chiptalarim
            </Button>
          </div>
        </div>

        {sessionId === null && (
          <div className="mx-auto max-w-7xl border-t border-white/[0.05]">
            <DateRail />
          </div>
        )}
      </header>

      <BottomSheet open={infoOpen} onClose={() => setInfoOpen(false)} title="Narxlar va aloqa">
        <PricingLegend />
        {cinema ? (
          <div className="mt-5 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
            <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-faint uppercase">Bogʻlanish</p>
            <div className="mt-2 flex flex-col gap-2 text-sm">
              <a href={cinema.phoneHref} className="font-mono font-semibold text-beam-200 tabular">
                {cinema.phone}
              </a>
              <a href={cinema.telegramUrl} target="_blank" rel="noreferrer" className="text-ink-muted hover:text-ink">
                Telegram: {cinema.telegram}
              </a>
              <a href={cinema.instagramUrl} target="_blank" rel="noreferrer" className="text-ink-muted hover:text-ink">
                Instagram: {cinema.instagram}
              </a>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
              Chiptani olish uchun seansni tanlab, oʻrinni band qiling. Toʻlovdan soʻng bandlash kodi beriladi.
            </p>
          </div>
        ) : null}
        <p className="mt-4 text-xs leading-relaxed text-ink-faint">
          Toʻlovni amalga oshirib, siz kinoteatr qoidalariga rozilik bildirasiz. Administrator repertuarni
          oʻzgartirish huquqini saqlab qoladi.
        </p>
      </BottomSheet>
    </>
  )
}
