import { useEffect } from 'react'

import { useMapInstance } from './MapContext'

const TILT_DEGREES = 50

export default function MapPitch({ enabled }: { enabled: boolean }) {
  const map = useMapInstance()

  useEffect(() => {
    const pitch = enabled ? TILT_DEGREES : 0
    if (enabled) map.dragRotate.enable()
    else map.dragRotate.disable()
    if (map.getPitch() !== pitch) map.easeTo({ pitch, duration: 400 })
  }, [map, enabled])

  return null
}
