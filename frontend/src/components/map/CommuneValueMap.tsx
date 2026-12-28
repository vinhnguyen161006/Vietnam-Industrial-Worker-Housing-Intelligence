import { lazy, type ReactNode, Suspense, useCallback, useMemo } from 'react'

import { useCommuneGeoJson } from '../../hooks/useCommuneGeoJson'
import type { CommuneFeatureProperties } from '../../types/commune'
import { classIndex, quantileBreaks } from '../../utils/classify'
import { formatInteger } from '../../utils/format'
import StatusPanel from '../common/StatusPanel'
import ChoroplethLegend from './ChoroplethLegend'
import { CHOROPLETH_CLASSES, classColor, NO_DATA_COLOR, SELECTED_STROKE, type Ramp } from './choropleth'
import OutlineLayer from './OutlineLayer'
import type { PathStyle } from './mapStyle'

const communeMapModule = import('./CommuneMap')
const CommuneMap = lazy(() => communeMapModule)

interface CommuneValueMapProps {
  values?: Record<string, number | null>
  legendTitle?: string
  ramp?: Ramp
  selected?: string | null
  highlighted?: string[]
  colors?: Record<string, string>
  onSelect?: (code: string) => void
  compact?: boolean
  printable?: boolean
  height?: string
  children?: ReactNode
  showLegend?: boolean
  formatValue?: (value: number) => string
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

export default function CommuneValueMap({
  values,
  legendTitle = '',
  ramp = 'blue',
  selected = null,
  highlighted = [],
  colors,
  onSelect,
  compact = false,
  printable = false,
  height = 'h-96',
  children,
  showLegend = true,
  formatValue = formatInteger,
}: CommuneValueMapProps) {
  const communes = useCommuneGeoJson()
  const breaks = useMemo(
    () => quantileBreaks(Object.values(values ?? {}).filter((value): value is number => value !== null), CHOROPLETH_CLASSES),
    [values],
  )
  const hasNoData = values ? communes.data?.features.some((feature) => values[feature.properties.commune_code] == null) ?? false : false

  const styleFor = useCallback(
    (item: CommuneFeatureProperties, isSelected: boolean): PathStyle => {
      const code = item.commune_code
      const marked = isSelected || highlighted.includes(code)
      let fillColor = NO_DATA_COLOR
      let fillOpacity = 0.35
      if (colors) {
        const custom = colors[code]
        if (custom) {
          fillColor = custom
          fillOpacity = 0.7
        }
      } else if (values) {
        const value = values[code]
        if (value !== null && value !== undefined) {
          fillColor = classColor(classIndex(value, breaks), breaks.length + 1, ramp)
          fillOpacity = 0.7
        }
      }
      return { color: marked ? SELECTED_STROKE : '#ffffff', weight: marked ? 2.5 : 0.8, fillColor, fillOpacity }
    },
    [values, colors, breaks, highlighted, ramp],
  )
  const tooltipFor = useCallback(
    (item: CommuneFeatureProperties) => {
      const value = values?.[item.commune_code]
      const text = values ? `<br>${escapeHtml(legendTitle)}: ${value === null || value === undefined ? 'không có dữ liệu' : formatValue(value)}` : ''
      return `<strong>${escapeHtml(item.commune_name)}</strong>${text}`
    },
    [values, legendTitle, formatValue],
  )
  const noExtrusion = useCallback(() => null, [])

  if (communes.loading) return <div className={height}><StatusPanel compact>Đang tải bản đồ...</StatusPanel></div>
  if (communes.error || !communes.data) {
    return (
      <div className={height}>
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: communes.reload }}>
          Không tải được ranh giới xã, phường: {communes.error ?? 'không có dữ liệu'}
        </StatusPanel>
      </div>
    )
  }

  return (
    <div className={`relative overflow-hidden rounded-xl border border-ink-100 ${height}`}>
      <Suspense fallback={<StatusPanel compact>Đang tải bản đồ...</StatusPanel>}>
        <CommuneMap
          compact={compact}
          printable={printable}
          data={communes.data}
          selectedCode={selected}
          onSelect={onSelect ?? (() => undefined)}
          styleFor={styleFor}
          tooltipFor={tooltipFor}
          extrudeBy={noExtrusion}
          extruded={false}
        >
          {communes.data.outline && <OutlineLayer geometry={communes.data.outline} color={SELECTED_STROKE} />}
          {children}
        </CommuneMap>
      </Suspense>
      {showLegend && values && (
        <div className={`pointer-events-none absolute right-3 z-[1000] rounded-lg bg-white/90 p-2 shadow ${compact ? 'bottom-8' : 'top-3'}`}>
          <ChoroplethLegend title={legendTitle} breaks={breaks} hasNoData={hasNoData} ramp={ramp} format={formatValue} />
        </div>
      )}
    </div>
  )
}
