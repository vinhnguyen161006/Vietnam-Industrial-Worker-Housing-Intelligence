import { formatInteger } from '../../utils/format'
import { classColor, NO_DATA_COLOR, type Ramp } from './choropleth'

interface ChoroplethLegendProps {
  title: string
  breaks: number[]
  hasNoData: boolean
  ramp?: Ramp
  format?: (value: number) => string
}

export default function ChoroplethLegend({ title, breaks, hasNoData, ramp = 'teal', format = formatInteger }: ChoroplethLegendProps) {
  const classCount = breaks.length + 1
  const classes = Array.from({ length: classCount }, (_, index) => {
    let label: string
    if (breaks.length === 0) label = 'Tất cả'
    else if (index === 0) label = `≤ ${format(breaks[0])}`
    else if (index === classCount - 1) label = `> ${format(breaks[index - 1])}`
    else label = `${format(breaks[index - 1])} – ${format(breaks[index])}`
    return { color: classColor(index, classCount, ramp), label }
  })

  return (
    <figure aria-label="Chú giải" className="flex flex-col gap-1.5 text-xs text-ink-700">
      <figcaption className="font-semibold text-ink-900">{title}</figcaption>
      <ul className="flex flex-col gap-1">
        {classes.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            <span className="inline-block h-3 w-6 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span>{item.label}</span>
          </li>
        ))}
        {hasNoData && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-6 rounded-sm" style={{ backgroundColor: NO_DATA_COLOR }} aria-hidden="true" />
            <span>Không có dữ liệu</span>
          </li>
        )}
      </ul>
    </figure>
  )
}
