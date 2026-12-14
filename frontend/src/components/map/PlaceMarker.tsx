import { useEffect } from 'react'

import { useMapInstance } from './MapContext'
import wemapgl from './wemap'

export interface PlacePoint {
  lng: number
  lat: number
  label: string
}

export default function PlaceMarker({ place }: { place: PlacePoint | null }) {
  const map = useMapInstance()

  useEffect(() => {
    if (!place) return
    const marker = new wemapgl.Marker({ color: '#1d4ed8' }).setLngLat([place.lng, place.lat]).addTo(map)
    map.flyTo({ center: [place.lng, place.lat], zoom: 14 })
    return () => {
      marker.remove()
    }
  }, [map, place])

  return null
}
