import { useEffect, useRef } from 'react'

import { useMapInstance } from './MapContext'
import { setContainerAttribute } from './mapLayerUtils'

interface MapClickPickerProps {
  enabled: boolean
  onPick: (point: { lat: number; lng: number }) => void
}

export default function MapClickPicker({ enabled, onPick }: MapClickPickerProps) {
  const map = useMapInstance()
  const pickRef = useRef(onPick)

  useEffect(() => {
    pickRef.current = onPick
  })

  useEffect(() => {
    if (!enabled) return
    function handle(event: { lngLat: { lat: number; lng: number } }) {
      pickRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng })
    }
    map.on('click', handle)
    setContainerAttribute(map, 'data-picking', 'true')
    return () => {
      map.off('click', handle)
      setContainerAttribute(map, 'data-picking', 'false')
    }
  }, [map, enabled])

  return null
}
