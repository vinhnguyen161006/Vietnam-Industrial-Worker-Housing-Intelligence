import { useEffect } from 'react'

import type { LatLng } from '../../types/market'
import { useMapInstance } from './MapContext'
import wemapgl from './wemap'

export default function SiteMarker({ point, label, color }: { point: LatLng; label: string; color: string }) {
  const map = useMapInstance()

  useEffect(() => {
    const element = document.createElement('div')
    element.textContent = label
    element.className = 'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow'
    element.style.backgroundColor = color
    const marker = new wemapgl.Marker({ element }).setLngLat([point.lng, point.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, point.lat, point.lng, label, color])

  return null
}
