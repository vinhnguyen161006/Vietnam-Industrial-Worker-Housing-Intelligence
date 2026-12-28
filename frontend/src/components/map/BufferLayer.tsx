import { useEffect } from 'react'

import type { BufferPoint } from '../../types/platform'
import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute } from './mapLayerUtils'

const POINTS = 'buffer-points'

function feature(item: BufferPoint, color: string) {
  return { type: 'Feature' as const, properties: { color }, geometry: { type: 'Point' as const, coordinates: [item.point.lng, item.point.lat] } }
}

export default function BufferLayer({ pois, companies }: { pois: BufferPoint[]; companies: BufferPoint[] }) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    const features = [...pois.map((item) => feature(item, '#ea580c')), ...companies.map((item) => feature(item, '#0f766e'))]
    map.addSource(POINTS, { type: 'geojson', data: { type: 'FeatureCollection', features } })
    map.addLayer({ id: POINTS, type: 'circle', source: POINTS, paint: { 'circle-radius': 5, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } })
    setContainerAttribute(map, 'data-buffer-features', String(features.length))
    return () => {
      setContainerAttribute(map, 'data-buffer-features', '0')
      removeLayers(map, [POINTS], POINTS)
    }
  }, [map, pois, companies, styleVersion])

  return null
}
