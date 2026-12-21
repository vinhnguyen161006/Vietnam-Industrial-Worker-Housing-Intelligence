import type { FeatureCollection, Point } from 'geojson'
import { useEffect, useRef } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { overlayAnchor, removeLayers, setContainerAttribute, setSourceData } from './mapLayerUtils'

export default function HeatLayer({ layerId, data }: { layerId: string; data: FeatureCollection<Point, object> }) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const dataRef = useRef(data)

  useEffect(() => {
    dataRef.current = data
  })

  useEffect(() => {
    const heatId = `${layerId}-heat`
    map.addSource(layerId, { type: 'geojson', data: dataRef.current })
    map.addLayer(
      {
        id: heatId,
        type: 'heatmap',
        source: layerId,
        paint: {
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 8, 8, 14, 28],
          'heatmap-intensity': 0.9,
          'heatmap-opacity': 0.8,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(15,118,110,0)', 0.2, '#99f6e4', 0.5, '#fbbf24', 0.8, '#ea580c', 1, '#991b1b'],
        },
      },
      overlayAnchor(map),
    )
    return () => {
      setContainerAttribute(map, `data-${layerId}-features`, '0')
      removeLayers(map, [heatId], layerId)
    }
  }, [map, layerId, styleVersion])

  useEffect(() => {
    setSourceData(map, layerId, data)
  }, [map, layerId, data, styleVersion])

  return null
}
