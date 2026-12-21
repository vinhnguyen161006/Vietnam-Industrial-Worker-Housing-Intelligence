import type { FeatureCollection, Point } from 'geojson'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useMapInstance, useStyleVersion } from './MapContext'
import { type LayerEvent, overlayAnchor, removeLayers, setContainerAttribute, setSourceData } from './mapLayerUtils'
import wemapgl, { type WemapPopup } from './wemap'

interface ClusterLayerProps<P extends object> {
  layerId: string
  data: FeatureCollection<Point, P>
  colorBy: unknown[]
  clusterColor: string
  individual?: boolean
  renderPopup?: (properties: P) => ReactNode
  onSelect?: (properties: P) => void
}

interface OpenPopup<P> {
  properties: P
  element: HTMLElement
}

interface ClusterSource {
  getClusterExpansionZoom: (clusterId: number, callback: (error: unknown, zoom: number) => void) => void
}

export default function ClusterLayer<P extends object>({ layerId, data, colorBy, clusterColor, individual = false, renderPopup, onSelect }: ClusterLayerProps<P>) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const [open, setOpen] = useState<OpenPopup<P> | null>(null)
  const dataRef = useRef(data)
  const selectRef = useRef(onSelect)

  useEffect(() => {
    dataRef.current = data
    selectRef.current = onSelect
  })

  useEffect(() => {
    const clusterId = `${layerId}-clusters`
    const pointId = `${layerId}-points`
    const anchor = overlayAnchor(map)
    map.addSource(layerId, { type: 'geojson', data: dataRef.current, cluster: !individual, clusterMaxZoom: 12, clusterRadius: 40 })
    map.addLayer(
      {
        id: clusterId,
        type: 'circle',
        source: layerId,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': clusterColor,
          'circle-opacity': 0.92,
          'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 23, 200, 29],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      },
      anchor,
    )
    map.addLayer({
      id: pointId,
      type: 'circle',
      source: layerId,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': colorBy as never,
        'circle-radius': individual
          ? ['interpolate', ['linear'], ['zoom'], 8, 6, 11, 8, 14, 12, 17, 16]
          : ['interpolate', ['linear'], ['zoom'], 9, 7, 12, 9, 14, 11, 17, 14],
        'circle-opacity': 1,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    })
    let popup: WemapPopup | null = null
    function handlePoint(event: LayerEvent) {
      const properties = event.features?.[0]?.properties as P | undefined
      if (!properties) return
      if (selectRef.current) {
        selectRef.current(properties)
        return
      }
      popup?.remove()
      const element = document.createElement('div')
      popup = new wemapgl.Popup({ closeButton: true, offset: 8, maxWidth: '280px' }).setLngLat(event.lngLat).setDOMContent(element).addTo(map)
      popup.on('close', () => setOpen(null))
      setOpen({ properties, element })
    }
    function handleCluster(event: LayerEvent) {
      const feature = event.features?.[0] as { properties?: { cluster_id?: number } } | undefined
      const id = feature?.properties?.cluster_id
      if (id === undefined) return
      const source = map.getSource(layerId) as unknown as ClusterSource
      source.getClusterExpansionZoom(id, (error, zoom) => {
        if (!error) map.easeTo({ center: [event.lngLat.lng, event.lngLat.lat], zoom: zoom + 0.5 })
      })
    }
    function pointer() {
      map.getCanvas().style.cursor = 'pointer'
    }
    function reset() {
      map.getCanvas().style.cursor = ''
    }
    map.on('click', pointId, handlePoint)
    map.on('click', clusterId, handleCluster)
    ;[pointId, clusterId].forEach((id) => {
      map.on('mouseenter', id, pointer)
      map.on('mouseleave', id, reset)
    })
    return () => {
      map.off('click', pointId, handlePoint)
      map.off('click', clusterId, handleCluster)
      ;[pointId, clusterId].forEach((id) => {
        map.off('mouseenter', id, pointer)
        map.off('mouseleave', id, reset)
      })
      popup?.remove()
      setContainerAttribute(map, `data-${layerId}-features`, '0')
      removeLayers(map, [pointId, clusterId], layerId)
    }
  }, [map, layerId, clusterColor, colorBy, individual, styleVersion])

  useEffect(() => {
    setSourceData(map, layerId, data)
  }, [map, layerId, data, styleVersion])

  return open && renderPopup ? createPortal(renderPopup(open.properties), open.element) : null
}
