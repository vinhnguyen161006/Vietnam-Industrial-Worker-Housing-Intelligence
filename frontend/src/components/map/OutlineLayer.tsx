import type { MultiPolygon } from 'geojson'
import { useEffect } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { overlayAnchor, removeLayers, setSourceData } from './mapLayerUtils'

const SOURCE_ID = 'province-outline'
const CASING_ID = 'province-outline-casing'
const LINE_ID = 'province-outline-line'

export default function OutlineLayer({ geometry, color }: { geometry: MultiPolygon; color: string }) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    const anchor = overlayAnchor(map)
    const layout = { 'line-join': 'round' as const, 'line-cap': 'round' as const }
    map.addSource(SOURCE_ID, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry } })
    map.addLayer({ id: CASING_ID, type: 'line', source: SOURCE_ID, layout, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 } }, anchor)
    map.addLayer({ id: LINE_ID, type: 'line', source: SOURCE_ID, layout, paint: { 'line-color': color, 'line-width': 3 } }, anchor)
    return () => removeLayers(map, [LINE_ID, CASING_ID], SOURCE_ID)
  }, [map, geometry, color, styleVersion])

  useEffect(() => {
    setSourceData(map, SOURCE_ID, { features: [{ type: 'Feature', properties: {}, geometry }] })
  }, [map, geometry, styleVersion])

  return null
}
