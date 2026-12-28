import type { LineString } from 'geojson'
import { useEffect } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute } from './mapLayerUtils'

export default function LineLayer({ id, line, color, dashed = false }: { id: string; line: LineString; color: string; dashed?: boolean }) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    const layout = { 'line-join': 'round' as const, 'line-cap': 'round' as const }
    map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: line } })
    map.addLayer({ id: `${id}-casing`, type: 'line', source: id, layout, paint: { 'line-color': '#ffffff', 'line-width': 8 } })
    map.addLayer({ id: `${id}-line`, type: 'line', source: id, layout, paint: { 'line-color': color, 'line-width': 4, ...(dashed ? { 'line-dasharray': [0.1, 2] } : {}) } })
    setContainerAttribute(map, `data-${id}`, String(line.coordinates.length))
    return () => {
      setContainerAttribute(map, `data-${id}`, '0')
      removeLayers(map, [`${id}-line`, `${id}-casing`], id)
    }
  }, [map, id, line, color, dashed, styleVersion])

  return null
}
