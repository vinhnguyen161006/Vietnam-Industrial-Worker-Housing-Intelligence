import type { PathOptions } from 'leaflet'
import { useState } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'

import type { CommuneFeatureCollection, CommuneFeatureProperties } from '../../types/commune'
import BoundaryLayer from './BoundaryLayer'

export const COMMUNE_MIN_ZOOM = 8

interface CommuneLayerProps {
  data: CommuneFeatureCollection
  selectedCode: string | null
  onSelect: (code: string) => void
  styleFor: (properties: CommuneFeatureProperties, selected: boolean) => PathOptions
  forceVisible: boolean
  tooltipFor?: (properties: CommuneFeatureProperties) => string
}

export default function CommuneLayer({ data, selectedCode, onSelect, styleFor, forceVisible, tooltipFor }: CommuneLayerProps) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  useMapEvents({
    zoomend: (event) => setZoom(event.target.getZoom()),
  })
  const visible = forceVisible || zoom >= COMMUNE_MIN_ZOOM
  if (!visible) return null
  return (
    <BoundaryLayer
      data={data}
      getId={(item) => item.commune_code}
      selectedId={selectedCode}
      onSelect={onSelect}
      styleFor={styleFor}
      tooltipFor={tooltipFor}
      fitSelected={false}
    />
  )
}
