import { useEffect, useRef } from 'react'

import type { CustomerGroup, GapWeights, MarketGapRow } from '../../types/platform'
import { formatDecimal } from '../../utils/format'
import { explainGap, gapParts } from '../../utils/gapText'

interface GapExplanationProps {
  row: MarketGapRow
  weights: GapWeights
  total: number
  customer?: CustomerGroup
  focusKey?: number
}

export default function GapExplanation({ row, weights, total, customer, focusKey = 0 }: GapExplanationProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const title = `Vì sao ${row.commune_name} hạng ${row.rank}`

  useEffect(() => {
    if (focusKey > 0) heading.current?.focus()
  }, [focusKey])

  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
      <h2 ref={heading} tabIndex={-1} className="text-base font-semibold text-ink-900 outline-none">
        {title}
      </h2>
      <dl className="flex flex-col gap-2 text-sm">
        {gapParts(row, weights, customer).map((part) => (
          <div key={part.key} className="grid grid-cols-[8rem_1fr_7rem] items-center gap-3">
            <dt className="text-ink-700">{part.label}</dt>
            <div aria-hidden="true" className="h-2 rounded-full bg-ink-100">
              <div className="h-2 rounded-full bg-brand-600" style={{ width: `${part.score}%` }} />
            </div>
            <dd className="text-right tabular-nums text-ink-900" data-contribution={part.contribution}>
              {formatDecimal(part.contribution)} / {formatDecimal(part.maximum)}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-700">
        {explainGap(row, weights, total, customer).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  )
}
