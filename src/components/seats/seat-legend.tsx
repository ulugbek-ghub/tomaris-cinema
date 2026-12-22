/** The key to the map. Shapes differ as well as colours, so it reads without hue. */
export function SeatLegend() {
  const items = [
    { state: 'free', label: 'Boʻsh' },
    { state: 'selected', label: 'Tanlangan' },
    { state: 'taken', label: 'Band qilingan' },
  ] as const

  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
      {items.map((item) => (
        <li key={item.state} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`grid size-5 place-items-center rounded-[30%] border ${
              item.state === 'free'
                ? 'border-white/20 bg-white/[0.07]'
                : item.state === 'selected'
                  ? 'border-beam-200/70 bg-beam-500/85'
                  : 'border-white/[0.05] bg-white/[0.03] opacity-45'
            }`}
          >
            <svg viewBox="0 0 28 24" className="w-3" aria-hidden="true">
              <rect x="3" y="7" width="22" height="14" rx="4.5" fill="currentColor" fillOpacity="0.4" />
              <rect x="5.5" y="2.5" width="17" height="7" rx="3.5" fill="currentColor" fillOpacity="0.4" />
            </svg>
          </span>
          <span className="text-xs text-ink-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  )
}