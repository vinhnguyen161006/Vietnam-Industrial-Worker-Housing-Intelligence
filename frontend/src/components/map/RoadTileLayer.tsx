import { useEffect } from 'react'

import { ROAD_TILE_URL } from '../../services/marketService'
import { useMapInstance, useStyleVersion } from './MapContext'
import { overlayAnchor, setContainerAttribute } from './mapLayerUtils'

const SOURCE_ID = 'roads'

const CLASSES = [
  { id: 'major', color: '#c2410c', minZoom: 8, widths: [8, 1.4, 16, 7] },
  { id: 'secondary', color: '#d97706', minZoom: 10, widths: [10, 0.9, 16, 4.5] },
  { id: 'street', color: '#475569', minZoom: 12, widths: [12, 0.5, 16, 3] },
  { id: 'alley', color: '#94a3b8', minZoom: 14, widths: [14, 0.4, 17, 2] },
] as const

export default function RoadTileLayer() {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()

  useEffect(() => {
    const anchor = overlayAnchor(map)
    setContainerAttribute(map, 'data-roads-source', 'pending')
    map.addSource(SOURCE_ID, { type: 'vector', tiles: [ROAD_TILE_URL], minzoom: 8, maxzoom: 16 })
    CLASSES.forEach((item) =>
      map.addLayer(
        {
          id: `roads-${item.id}`,
          type: 'line',
          source: SOURCE_ID,
          'source-layer': 'roads',
          minzoom: item.minZoom,
          filter: ['==', ['get', 'road_class'], item.id],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': item.color, 'line-width': ['interpolate', ['linear'], ['zoom'], ...item.widths], 'line-opacity': 0.9 },
        },
        anchor,
      ),
    )
    function handleSource(event: { sourceId?: string; isSourceLoaded?: boolean }) {
      if (event.sourceId === SOURCE_ID && event.isSourceLoaded) setContainerAttribute(map, 'data-roads-source', 'loaded')
    }
    map.on('sourcedata', handleSource)
    return () => {
      map.off('sourcedata', handleSource)
      setContainerAttribute(map, 'data-roads-source', 'removed')
      try {
        CLASSES.forEach((item) => {
          if (map.getLayer(`roads-${item.id}`)) map.removeLayer(`roads-${item.id}`)
        })
        if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID)
      } catch {
        return
      }
    }
  }, [map, styleVersion])

  return null
}
