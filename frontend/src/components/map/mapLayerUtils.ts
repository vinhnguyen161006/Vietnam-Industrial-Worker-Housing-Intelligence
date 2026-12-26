import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'

import type { WemapMap } from './wemap'

export interface LayerEvent {
  features?: { properties?: Record<string, unknown> | null }[]
  lngLat: { lng: number; lat: number }
}

type Bounds = [[number, number], [number, number]]

export function hideBasemapLabels(map: WemapMap) {
  map.getStyle()?.layers?.forEach((layer) => {
    if (layer.type === 'symbol') map.setLayoutProperty(layer.id, 'visibility', 'none')
  })
}

const OVERLAY_LAYER_IDS = [
  'province-outline-casing',
  'province-outline-line',
  'route-line',
  'roads-major',
  'pois-clusters',
  'companies-clusters',
  'parks-circle',
]

export function overlayAnchor(map: WemapMap): string | undefined {
  return OVERLAY_LAYER_IDS.find((id) => map.getLayer(id))
}

export const EMPTY_COLLECTION = { type: 'FeatureCollection' as const, features: [] }

export function setContainerAttribute(map: WemapMap, name: string, value: string) {
  map.getContainer().setAttribute(name, value)
}

export function setCursor(map: WemapMap, cursor: string) {
  const canvas = map.getCanvas() as HTMLCanvasElement | undefined
  if (canvas) canvas.style.cursor = cursor
}

export function setSourceData(map: WemapMap, sourceId: string, data: { features: unknown[] }) {
  const source = map.getSource(sourceId) as unknown as { setData: (value: object) => void } | undefined
  source?.setData({ type: 'FeatureCollection', features: data.features })
  setContainerAttribute(map, `data-${sourceId}-features`, String(data.features.length))
}

export function removeLayers(map: WemapMap, layerIds: string[], sourceId: string) {
  try {
    layerIds.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id)
    })
    if (map.getSource(sourceId)) map.removeSource(sourceId)
  } catch {
    return
  }
}

function extend(bounds: Bounds, position: Position) {
  bounds[0][0] = Math.min(bounds[0][0], position[0])
  bounds[0][1] = Math.min(bounds[0][1], position[1])
  bounds[1][0] = Math.max(bounds[1][0], position[0])
  bounds[1][1] = Math.max(bounds[1][1], position[1])
}

export function boundsOf(feature: Feature<Polygon | MultiPolygon>): Bounds {
  const bounds: Bounds = [
    [Infinity, Infinity],
    [-Infinity, -Infinity],
  ]
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
  polygons.forEach((rings) => rings.forEach((ring) => ring.forEach((position) => extend(bounds, position))))
  return bounds
}
