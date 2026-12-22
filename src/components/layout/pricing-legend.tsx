import { CHILD_TICKET_PRICE_UZS, EVENING_SHOW_START_HOUR } from '@/domain/pricing'
import { formatUzs } from '@/domain/format'

/**
 * The pricing rules, stated plainly.
 *
 * The rules are the part of a cinema booking people get wrong, so they are
 * written out rather than left for the customer to infer from the total.
 */
export function PricingLegend() {
  const rules = [
    { label: '8 yoshdan katta', value: 'Seans narxi' },
    { label: '3–7 yosh', value: formatUzs(CHILD_TICKET_PRICE_UZS) },
    { label: '3 yoshdan kichik', value: 'Bepul' },
  ]

  return (
    <section aria-labelledby="pricing-legend-title" className="mt-5">
      <h3
        id="pricing-legend-title"
        className="text-[11px] font-semibold tracking-[0.1em] text-ink-faint uppercase"
      >
        Narxlar qanday hisoblanadi
      </h3>

      <dl className="mt-2.5 divide-y divide-white/[0.07]">
        {rules.map((rule) => (
          <div key={rule.label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-sm text-ink-muted">{rule.label}</dt>
            <dd className="font-mono text-sm font-semibold tabular text-ink">{rule.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 flex gap-2.5 rounded-xl bg-white/[0.035] p-3 text-xs leading-relaxed text-ink-muted">
        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-beam-500" />
        <span>
          <span className="font-semibold text-ink">
            Kechki seanslar
          </span>{' '}
          — {EVENING_SHOW_START_HOUR}:00 dan keyin boshlanadigan sessiyalarda 3–7 yosh
          uchun yassi narx qoʻllanilmaydi. 3 yoshdan kichik bolalar esa har doim
          bepul.
        </span>
      </p>
    </section>
  )
}