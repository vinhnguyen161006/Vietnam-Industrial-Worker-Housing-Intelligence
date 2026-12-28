import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { PointFeatureCollection } from '../../types/park'
import { useMapInstance, useStyleVersion } from './MapContext'
import { removeLayers, setContainerAttribute, setCursor, setSourceData, type LayerEvent } from './mapLayerUtils'
import wemapgl, { type WemapPopup } from './wemap'

type PointProperties = Record<string, string | number | null>

interface PointLayerProps {
  layerId: string
  data: PointFeatureCollection
  color: string
  radius: number
  interactive?: boolean
  renderPopup: (properties: PointProperties) => ReactNode
}

interface OpenPopup {
  properties: PointProperties
  element: HTMLElement
}

function keyOf(properties: PointProperties, index: number): string {
  return String(properties.park_code ?? properties.project_code ?? index)
}

export default function PointLayer({ layerId, data, color, radius, interactive = true, renderPopup }: PointLayerProps) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const [open, setOpen] = useState<OpenPopup | null>(null)
  const interactiveRef = useRef(interactive)
  const propertiesByKey = useRef(new Map<string, PointProperties>())

  const keyed = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: data.features.map((feature, index) => ({
        ...feature,
        properties: { _key: keyOf(feature.properties, index) },
      })),
    }),
    [data],
  )
  const keyedRef = useRef(keyed)

  useEffect(() => {
    keyedRef.current = keyed
    interactiveRef.current = interactive
    propertiesByKey.current = new Map(data.features.map((feature, index) => [keyOf(feature.properties, index), feature.properties]))
  })

  useEffect(() => {
    const circleId = `${layerId}-circle`
    map.addSource(layerId, { type: 'geojson', data: keyedRef.current })
    map.addLayer({
      id: circleId,
      type: 'circle',
      source: layerId,
      paint: {
        'circle-radius': radius,
        'circle-color': color,
        'circle-opacity': 0.95,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    })
    let popup: WemapPopup | null = null
    function handleClick(event: LayerEvent) {
      const key = event.features?.[0]?.properties?._key
      const properties = typeof key === 'string' ? propertiesByKey.current.get(key) : undefined
      if (!properties || !interactiveRef.current) return
      popup?.remove()
      const element = document.createElement('div')
      popup = new wemapgl.Popup({ closeButton: true, offset: 8 }).setLngLat(event.lngLat).setDOMContent(element).addTo(map)
      popup.on('close', () => setOpen(null))
      setOpen({ properties, element })
    }
    function handleEnter() {
      setCursor(map, 'pointer')
    }
    function handleLeave() {
      setCursor(map, '')
    }
    map.on('click', circleId, handleClick)
    map.on('mouseenter', circleId, handleEnter)
    map.on('mouseleave', circleId, handleLeave)
    return () => {
      map.off('click', circleId, handleClick)
      map.off('mouseenter', circleId, handleEnter)
      map.off('mouseleave', circleId, handleLeave)
      popup?.remove()
      setContainerAttribute(map, `data-${layerId}-features`, '0')
      removeLayers(map, [circleId], layerId)
    }
  }, [map, layerId, color, radius, styleVersion])

  useEffect(() => {
    setSourceData(map, layerId, keyed)
  }, [map, layerId, keyed, styleVersion])

  return open ? createPortal(renderPopup(open.properties), open.element) : null
}
