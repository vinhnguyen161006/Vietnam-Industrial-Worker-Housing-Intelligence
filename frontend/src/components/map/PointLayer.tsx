import { CircleMarker, Popup } from 'react-leaflet'

import type { PointFeatureCollection } from '../../types/park'

interface PointLayerProps {
  data: PointFeatureCollection
  color: string
  radius: number
  renderPopup: (properties: Record<string, string | number | null>) => React.ReactNode
}

export default function PointLayer({ data, color, radius, renderPopup }: PointLayerProps) {
  return (
    <>
      {data.features.map((feature, index) => {
        const [lng, lat] = feature.geometry.coordinates
        return (
          <CircleMarker
            key={`${feature.properties.park_code ?? feature.properties.project_code ?? index}`}
            center={[lat, lng]}
            radius={radius}
            pane="markerPane"
            pathOptions={{ color: '#ffffff', weight: 1.5, fillColor: color, fillOpacity: 0.95 }}
          >
            <Popup>{renderPopup(feature.properties)}</Popup>
          </CircleMarker>
        )
      })}
    </>
  )
}
