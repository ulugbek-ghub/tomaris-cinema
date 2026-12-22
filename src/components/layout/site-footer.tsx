import { ADMIN_PATH } from '@/lib/router'
import { useProgrammeStore } from '@/stores/programme-store'

export function SiteFooter() {
  const cinema = useProgrammeStore((state) => state.data?.cinema)

  return (
    <footer className="border-t border-white/[0.06] bg-abyss/50">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-display text-sm font-bold text-ink">Toʻmaris Cinema</p>
          <p className="mt-1 text-xs text-ink-faint">
            Chipta va joy band qilish · onlayn toʻlov bilan
          </p>
        </div>

        {cinema ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
            <a href={cinema.phoneHref} className="font-mono font-semibold text-beam-200 tabular">
              {cinema.phone}
            </a>
            <a href={cinema.telegramUrl} target="_blank" rel="noreferrer" className="hover:text-ink">
              Telegram {cinema.telegram}
            </a>
            <a href={cinema.instagramUrl} target="_blank" rel="noreferrer" className="hover:text-ink">
              Instagram
            </a>
          </div>
        ) : null}

        <a
          href={ADMIN_PATH}
          className="text-[11px] font-medium text-ink-faint transition-colors hover:text-ink-muted"
        >
          Xodimlar uchun
        </a>
      </div>
    </footer>
  )
}
