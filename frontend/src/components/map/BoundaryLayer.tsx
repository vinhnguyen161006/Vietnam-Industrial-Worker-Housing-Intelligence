import type { Feature, FeatureCollection, Geometry, GeoJsonObject, MultiPolygon, Polygon } from 'geojson'
import type { Layer, PathOptions, Polygon as LeafletPolygon } from 'leaflet'
import { useEffect, useRef } from 'react'
import { GeoJSON, useMap } from 'react-leaflet'

interface BoundaryLayerProps<P extends object> {
  data: FeatureCollection<Polygon | MultiPolygon, P>
  getId: (properties: P) => string
  selectedId: string | null
  onSelect: (id: string) => void
  styleFor: (properties: P, selected: boolean) => PathOptions
}

interface RegisteredLayer<P> {
  polygon: LeafletPolygon
  properties: P
}

export default function BoundaryLayer<P extends object>({
  data,
  getId,
  selectedId,
  onSelect,
  styleFor,
}: BoundaryLayerProps<P>) {
  const map = useMap()
  const layers = useRef(new Map<string, RegisteredLayer<P>>())
  const latest = useRef({ getId, onSelect, styleFor, selectedId })

  useEffect(() => {
    latest.current = { getId, onSelect, styleFor, selectedId }
  })

  useEffect(() => {
    layers.current.forEach(({ polygon, properties }, id) => {
      polygon.setStyle(styleFor(properties, id === selectedId))
    })
    const selected = selectedId ? layers.current.get(selectedId) : undefined
    if (selected) {
      selected.polygon.bringToFront()
      map.fitBounds(selected.polygon.getBounds(), { padding: [40, 40], maxZoom: 8 })
    }
  }, [data, map, selectedId, styleFor])

  function handleFeature(feature: Feature<Geometry, P>, layer: Layer) {
    const properties = feature.properties as P
    const id = latest.current.getId(properties)
    const polygon = layer as LeafletPolygon
    layers.current.set(id, { polygon, properties })
    polygon.on({
      click: () => latest.current.onSelect(id),
      mouseover: () => polygon.setStyle({ weight: 2.5 }),
      mouseout: () => {
        const entry = layers.current.get(id)
        if (entry) {
          polygon.setStyle(latest.current.styleFor(entry.properties, id === latest.current.selectedId))
        }
      },
    })
  }

  return <GeoJSON data={data as GeoJsonObject} onEachFeature={handleFeature} />
}
