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
  renderPopup: (properties: P) => ReactNode
}

interface OpenPopup<P> {
  properties: P
  element: HTMLElement
}

interface ClusterSource {
  getClusterExpansionZoom: (clusterId: number, callback: (error: unknown, zoom: number) => void) => void
}

export default function ClusterLayer<P extends object>({ layerId, data, colorBy, clusterColor, renderPopup }: ClusterLayerProps<P>) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const [open, setOpen] = useState<OpenPopup<P> | null>(null)
  const dataRef = useRef(data)

  useEffect(() => {
    dataRef.current = data
  })

  useEffect(() => {
    const clusterId = `${layerId}-clusters`
    const pointId = `${layerId}-points`
    const anchor = overlayAnchor(map)
    map.addSource(layerId, { type: 'geojson', data: dataRef.current, cluster: true, clusterMaxZoom: 14, clusterRadius: 44 })
    map.addLayer(
      {
        id: clusterId,
        type: 'circle',
        source: layerId,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': clusterColor,
          'circle-opacity': 0.82,
          'circle-radius': ['step', ['get', 'point_count'], 11, 10, 15, 50, 20, 200, 26],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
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
        'circle-radius': 5,
        'circle-opacity': 0.95,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.2,
      },
    })
    let popup: WemapPopup | null = null
    function handlePoint(event: LayerEvent) {
      const properties = event.features?.[0]?.properties as P | undefined
      if (!properties) return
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
  }, [map, layerId, clusterColor, colorBy, styleVersion])

  useEffect(() => {
    setSourceData(map, layerId, data)
  }, [map, layerId, data, styleVersion])

  return open ? createPortal(renderPopup(open.properties), open.element) : null
}
