import type { Polygon } from 'geojson'
import { useEffect } from 'react'

import type { BufferPoint } from '../../types/platform'
import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute } from './mapLayerUtils'
import wemapgl from './wemap'

interface BufferLayerProps {
  polygon: Polygon
  center: { lat: number; lng: number }
  pois: BufferPoint[]
  companies: BufferPoint[]
}

const SOURCE = 'buffer'
const POINTS = 'buffer-points'

export default function BufferLayer({ polygon, center, pois, companies }: BufferLayerProps) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    map.addSource(SOURCE, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: polygon } })
    map.addLayer({ id: 'buffer-fill', type: 'fill', source: SOURCE, paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.12 } })
    map.addLayer({ id: 'buffer-line', type: 'line', source: SOURCE, paint: { 'line-color': '#1d4ed8', 'line-width': 2, 'line-dasharray': [2, 1] } })
    const bounds = polygon.coordinates[0].reduce(
      (box, [lng, lat]) => [
        [Math.min(box[0][0], lng), Math.min(box[0][1], lat)],
        [Math.max(box[1][0], lng), Math.max(box[1][1], lat)],
      ],
      [
        [180, 90],
        [-180, -90],
      ],
    )
    map.fitBounds(bounds as [[number, number], [number, number]], { padding: 40, duration: 400 })
    setContainerAttribute(map, 'data-buffer-features', String(pois.length + companies.length))
    return () => {
      setContainerAttribute(map, 'data-buffer-features', '0')
      removeLayers(map, ['buffer-fill', 'buffer-line'], SOURCE)
    }
  }, [map, polygon, styleVersion, pois.length, companies.length])

  useEffect(() => {
    const features = [
      ...pois.map((item) => ({ type: 'Feature' as const, properties: { color: '#ea580c' }, geometry: { type: 'Point' as const, coordinates: [item.point.lng, item.point.lat] } })),
      ...companies.map((item) => ({ type: 'Feature' as const, properties: { color: '#0f766e' }, geometry: { type: 'Point' as const, coordinates: [item.point.lng, item.point.lat] } })),
    ]
    map.addSource(POINTS, { type: 'geojson', data: { type: 'FeatureCollection', features } })
    map.addLayer({ id: POINTS, type: 'circle', source: POINTS, paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } })
    return () => removeLayers(map, [POINTS], POINTS)
  }, [map, pois, companies, styleVersion])

  useEffect(() => {
    const marker = new wemapgl.Marker({ color: '#b91c1c' }).setLngLat([center.lng, center.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, center.lat, center.lng])

  return null
}
