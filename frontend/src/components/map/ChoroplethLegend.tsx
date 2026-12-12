import { formatInteger } from '../../utils/format'
import { CHOROPLETH_COLORS, NO_DATA_COLOR } from './choropleth'

interface ChoroplethLegendProps {
  breaks: number[]
  hasNoData: boolean
}

export default function ChoroplethLegend({ breaks, hasNoData }: ChoroplethLegendProps) {
  const classes = CHOROPLETH_COLORS.map((color, index) => {
    let label: string
    if (index === 0) {
      label = `≤ ${formatInteger(breaks[0])}`
    } else if (index === CHOROPLETH_COLORS.length - 1) {
      label = `> ${formatInteger(breaks[index - 1])}`
    } else {
      label = `${formatInteger(breaks[index - 1])} – ${formatInteger(breaks[index])}`
    }
    return { color, label }
  })

  return (
    <div className="absolute bottom-4 left-4 z-[1000] rounded-xl border border-slate-200 bg-white/95 p-3 text-xs text-slate-700 shadow-md">
      <p className="mb-2 font-semibold text-slate-900">Population density (persons/km²)</p>
      <ul className="flex flex-col gap-1">
        {classes.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span>{item.label}</span>
          </li>
        ))}
        {hasNoData && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm" style={{ backgroundColor: NO_DATA_COLOR }} aria-hidden="true" />
            <span>No data</span>
          </li>
        )}
      </ul>
    </div>
  )
}
