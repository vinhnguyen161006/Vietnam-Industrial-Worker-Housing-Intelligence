import type { MultiPolygon, Polygon } from 'geojson'
import { useEffect } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute } from './mapLayerUtils'

interface AreaLayerProps {
  id: string
  polygon: Polygon | MultiPolygon
  color: string
  opacity?: number
}

export default function AreaLayer({ id, polygon, color, opacity = 0.15 }: AreaLayerProps) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: polygon } })
    map.addLayer({ id: `${id}-fill`, type: 'fill', source: id, paint: { 'fill-color': color, 'fill-opacity': opacity } })
    map.addLayer({ id: `${id}-line`, type: 'line', source: id, paint: { 'line-color': color, 'line-width': 2 } })
    setContainerAttribute(map, `data-${id}`, 'true')
    return () => {
      setContainerAttribute(map, `data-${id}`, 'false')
      removeLayers(map, [`${id}-fill`, `${id}-line`], id)
    }
  }, [map, id, polygon, color, opacity, styleVersion])

  return null
}
