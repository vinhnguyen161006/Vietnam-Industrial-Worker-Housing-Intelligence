import { useEffect, useRef } from 'react'

import { ROAD_TILE_URL } from '../../services/marketService'
import type { RoadClass } from '../../types/market'
import { ROAD_CLASS_COLORS } from '../../utils/labels'
import { useMapInstance, useStyleVersion } from './MapContext'
import { overlayAnchor, setContainerAttribute } from './mapLayerUtils'

const SOURCE_ID = 'roads'

const CLASSES: { id: RoadClass; minZoom: number; widths: number[] }[] = [
  { id: 'national', minZoom: 8, widths: [8, 1.8, 16, 8] },
  { id: 'provincial', minZoom: 10, widths: [10, 1.2, 16, 6] },
  { id: 'inter_commune', minZoom: 12, widths: [12, 0.8, 16, 4.5] },
  { id: 'local', minZoom: 13, widths: [13, 0.5, 16, 3] },
  { id: 'alley', minZoom: 14, widths: [14, 0.4, 17, 2] },
]

interface RoadTileLayerProps {
  classes?: RoadClass[]
  onSelect?: (roadId: number) => void
}

interface RoadClick {
  features?: { id?: number | string }[]
}

export default function RoadTileLayer({ classes, onSelect }: RoadTileLayerProps) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const selectRef = useRef(onSelect)
  const visible = (classes ?? CLASSES.map((item) => item.id)).join(',')

  useEffect(() => {
    selectRef.current = onSelect
  })

  useEffect(() => {
    const anchor = overlayAnchor(map)
    const shown = visible.split(',')
    setContainerAttribute(map, 'data-roads-source', 'pending')
    map.addSource(SOURCE_ID, { type: 'vector', tiles: [ROAD_TILE_URL], minzoom: 8, maxzoom: 16 })
    const layerIds: string[] = []
    CLASSES.filter((item) => shown.includes(item.id)).forEach((item) => {
      const id = `roads-${item.id}`
      layerIds.push(id)
      map.addLayer(
        {
          id,
          type: 'line',
          source: SOURCE_ID,
          'source-layer': 'roads',
          minzoom: item.minZoom,
          filter: ['==', ['get', 'road_class'], item.id],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': ROAD_CLASS_COLORS[item.id], 'line-width': ['interpolate', ['linear'], ['zoom'], ...item.widths], 'line-opacity': 0.9 },
        },
        anchor,
      )
    })
    function handleSource(event: { sourceId?: string; isSourceLoaded?: boolean }) {
      if (event.sourceId === SOURCE_ID && event.isSourceLoaded) setContainerAttribute(map, 'data-roads-source', 'loaded')
    }
    function handleClick(event: RoadClick) {
      const id = Number(event.features?.[0]?.id)
      if (Number.isFinite(id)) selectRef.current?.(id)
    }
    function pointer() {
      map.getCanvas().style.cursor = 'pointer'
    }
    function reset() {
      map.getCanvas().style.cursor = ''
    }
    map.on('sourcedata', handleSource)
    layerIds.forEach((id) => {
      map.on('click', id, handleClick)
      map.on('mouseenter', id, pointer)
      map.on('mouseleave', id, reset)
    })
    return () => {
      map.off('sourcedata', handleSource)
      layerIds.forEach((id) => {
        map.off('click', id, handleClick)
        map.off('mouseenter', id, pointer)
        map.off('mouseleave', id, reset)
      })
      setContainerAttribute(map, 'data-roads-source', 'removed')
      try {
        layerIds.forEach((id) => {
          if (map.getLayer(id)) map.removeLayer(id)
        })
        if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID)
      } catch {
        return
      }
    }
  }, [map, styleVersion, visible])

  return null
}
