import type { MultiPolygon, Polygon } from 'geojson'
import { useEffect } from 'react'

import { useMapInstance } from './MapContext'
import { boundsOf } from './mapLayerUtils'

export interface FitPadding {
  top: number
  bottom: number
  left: number
  right: number
}

export default function FitBounds({ shapes, padding = 40 }: { shapes: (Polygon | MultiPolygon)[]; padding?: number | FitPadding }) {
  const map = useMapInstance()

  useEffect(() => {
    if (shapes.length === 0) return
    const coordinates = shapes.flatMap((shape) => (shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates))
    map.fitBounds(boundsOf({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } }), { padding, duration: 400 })
  }, [map, shapes, padding])

  return null
}
