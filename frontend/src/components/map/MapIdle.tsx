import { useEffect, useRef } from 'react'

import { useMapInstance } from './MapContext'

export default function MapIdle({ onIdle }: { onIdle: () => void }) {
  const map = useMapInstance()
  const idleRef = useRef(onIdle)

  useEffect(() => {
    idleRef.current = onIdle
  })

  useEffect(() => {
    const handle = () => idleRef.current()
    map.on('idle', handle)
    map.triggerRepaint()
    return () => {
      map.off('idle', handle)
    }
  }, [map])

  return null
}
