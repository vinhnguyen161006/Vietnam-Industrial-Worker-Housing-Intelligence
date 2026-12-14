import { useEffect } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { EMPTY_COLLECTION, removeLayers, setSourceData } from './mapLayerUtils'

const SOURCE_ID = 'route'
const LINE_ID = 'route-line'
const ROUTE_COLOR = '#1d4ed8'

export default function RouteLayer({ coordinates }: { coordinates: [number, number][] | null }) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    map.addSource(SOURCE_ID, { type: 'geojson', data: EMPTY_COLLECTION })
    map.addLayer({
      id: LINE_ID,
      type: 'line',
      source: SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ROUTE_COLOR, 'line-width': 5, 'line-opacity': 0.85 },
    })
    return () => removeLayers(map, [LINE_ID], SOURCE_ID)
  }, [map, styleVersion])

  useEffect(() => {
    const features = coordinates
      ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates } }]
      : []
    setSourceData(map, SOURCE_ID, { features })
    if (!map.getLayer(LINE_ID)) return
    const points = map.getStyle()?.layers?.find((layer) => layer.id === 'parks-circle' || layer.id === 'housing-circle')
    map.moveLayer(LINE_ID, points?.id)
  }, [map, coordinates, styleVersion])

  useEffect(() => {
    if (!coordinates || coordinates.length === 0) return
    const bounds = coordinates.reduce(
      (box, [lng, lat]): [[number, number], [number, number]] => [
        [Math.min(box[0][0], lng), Math.min(box[0][1], lat)],
        [Math.max(box[1][0], lng), Math.max(box[1][1], lat)],
      ],
      [[Infinity, Infinity], [-Infinity, -Infinity]] as [[number, number], [number, number]],
    )
    const wide = map.getContainer().clientWidth >= 768
    map.fitBounds(bounds, {
      padding: wide ? { left: 290, top: 60, right: 350, bottom: 60 } : { left: 20, top: 140, right: 20, bottom: 260 },
      maxZoom: 14,
    })
  }, [map, coordinates])

  return null
}
