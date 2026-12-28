import { useEffect, useRef } from 'react'

import type { GridCell } from '../../types/platform'
import { SELECTED_STROKE } from './choropleth'
import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute, setCursor, type LayerEvent } from './mapLayerUtils'

interface GridLayerProps {
  cells: GridCell[]
  colorOf: (cell: GridCell) => string
  selected: number | null
  onSelect: (id: number) => void
}

const SOURCE = 'grid'

export default function GridLayer({ cells, colorOf, selected, onSelect }: GridLayerProps) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const selectRef = useRef(onSelect)

  useEffect(() => {
    selectRef.current = onSelect
  })

  useEffect(() => {
    const features = cells.map((cell) => ({
      type: 'Feature' as const,
      properties: { id: cell.id, color: colorOf(cell), selected: cell.id === selected },
      geometry: cell.polygon,
    }))
    map.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features } })
    map.addLayer({ id: 'grid-fill', type: 'fill', source: SOURCE, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.65 } })
    map.addLayer({
      id: 'grid-line',
      type: 'line',
      source: SOURCE,
      paint: { 'line-color': ['case', ['get', 'selected'], SELECTED_STROKE, '#ffffff'], 'line-width': ['case', ['get', 'selected'], 3, 0.5] },
    })
    setContainerAttribute(map, 'data-grid-features', String(features.length))
    function handleClick(event: LayerEvent) {
      const id = event.features?.[0]?.properties?.id
      if (typeof id === 'number') selectRef.current(id)
    }
    const enter = () => setCursor(map, 'pointer')
    const leave = () => setCursor(map, '')
    map.on('click', 'grid-fill', handleClick)
    map.on('mouseenter', 'grid-fill', enter)
    map.on('mouseleave', 'grid-fill', leave)
    return () => {
      map.off('click', 'grid-fill', handleClick)
      map.off('mouseenter', 'grid-fill', enter)
      map.off('mouseleave', 'grid-fill', leave)
      setContainerAttribute(map, 'data-grid-features', '0')
      removeLayers(map, ['grid-fill', 'grid-line'], SOURCE)
    }
  }, [map, cells, colorOf, selected, styleVersion])

  return null
}
