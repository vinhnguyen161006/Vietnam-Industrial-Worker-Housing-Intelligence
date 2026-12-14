import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { useEffect, useMemo, useRef } from 'react'

import { useMapInstance, useStyleVersion } from './MapContext'
import { boundsOf, EMPTY_COLLECTION, type LayerEvent, overlayAnchor, removeLayers, setContainerAttribute, setSourceData } from './mapLayerUtils'
import type { PathStyle } from './mapStyle'
import wemapgl from './wemap'

interface BoundaryLayerProps<P extends object> {
  data: FeatureCollection<Polygon | MultiPolygon, P>
  getId: (properties: P) => string
  selectedId: string | null
  onSelect: (id: string) => void
  styleFor: (properties: P, selected: boolean) => PathStyle
  tooltipFor?: (properties: P) => string
  fitSelected?: boolean
  raiseSelected?: boolean
  layerId?: string
  extrudeBy?: (properties: P) => number | null
  extruded?: boolean
}

const HOVER_WEIGHT = 2.5
const EXTRUSION_HEIGHT_M = 12000

export default function BoundaryLayer<P extends object>({
  data,
  getId,
  selectedId,
  onSelect,
  styleFor,
  tooltipFor,
  fitSelected = true,
  raiseSelected = true,
  layerId = 'provinces',
  extrudeBy,
  extruded = false,
}: BoundaryLayerProps<P>) {
  const map = useMapInstance()
  const styleVersion = useStyleVersion()
  const latest = useRef({ getId, onSelect, tooltipFor })
  const extrudable = extrudeBy !== undefined

  const propertiesById = useMemo(
    () => new Map(data.features.map((feature) => [latest.current.getId(feature.properties), feature.properties])),
    [data],
  )
  const propertiesRef = useRef(propertiesById)

  const baked = useMemo(() => {
    const heights = extrudeBy ? data.features.map((feature) => extrudeBy(feature.properties)) : []
    const tallest = Math.max(0, ...heights.filter((value): value is number => value !== null))
    return {
      type: 'FeatureCollection' as const,
      features: data.features.map((feature, index) => {
        const id = latest.current.getId(feature.properties)
        const style = styleFor(feature.properties, id === selectedId)
        const height = heights[index]
        return {
          type: 'Feature' as const,
          geometry: feature.geometry,
          properties: {
            _id: id,
            _selected: id === selectedId ? 1 : 0,
            _fill: style.fillColor ?? '#ffffff',
            _opacity: style.fillOpacity ?? 0,
            _stroke: style.color ?? '#7d8ba1',
            _width: style.weight ?? 1,
            _height: height === null || height === undefined || tallest === 0 ? 0 : height / tallest,
          },
        }
      }),
    }
  }, [data, styleFor, selectedId, extrudeBy])

  useEffect(() => {
    latest.current = { getId, onSelect, tooltipFor }
    propertiesRef.current = propertiesById
  })

  useEffect(() => {
    const fillId = `${layerId}-fill`
    const lineId = `${layerId}-line`
    const selectedLineId = `${layerId}-selected`
    const extrudeId = `${layerId}-extrude`
    removeLayers(map, [selectedLineId, lineId, extrudeId, fillId], layerId)
    const anchor = overlayAnchor(map)
    map.addSource(layerId, { type: 'geojson', data: EMPTY_COLLECTION, promoteId: '_id' })
    map.addLayer(
      {
        id: fillId,
        type: 'fill',
        source: layerId,
        paint: { 'fill-color': ['get', '_fill'], 'fill-opacity': ['get', '_opacity'] },
      },
      anchor,
    )
    if (extrudable) {
      map.addLayer(
        {
          id: extrudeId,
          type: 'fill-extrusion',
          source: layerId,
          layout: { visibility: 'none' },
          paint: {
            'fill-extrusion-color': ['get', '_fill'],
            'fill-extrusion-height': ['*', ['get', '_height'], EXTRUSION_HEIGHT_M],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.9,
          },
        },
        anchor,
      )
    }
    map.addLayer(
      {
        id: lineId,
        type: 'line',
        source: layerId,
        paint: {
          'line-color': ['get', '_stroke'],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], HOVER_WEIGHT, ['get', '_width']],
        },
      },
      anchor,
    )
    map.addLayer(
      {
        id: selectedLineId,
        type: 'line',
        source: layerId,
        filter: ['==', ['get', '_selected'], 1],
        paint: { 'line-color': ['get', '_stroke'], 'line-width': ['get', '_width'] },
      },
      anchor,
    )

    const targets = extrudable ? [fillId, extrudeId] : [fillId]
    const popup = new wemapgl.Popup({ closeButton: false, closeOnClick: false, className: 'map-tooltip', offset: 8 })
    let hovered: string | null = null
    function clearHover() {
      if (hovered !== null) map.setFeatureState({ source: layerId, id: hovered }, { hover: false })
      hovered = null
    }
    function idOf(event: LayerEvent): string | null {
      const value = event.features?.[0]?.properties?._id
      return typeof value === 'string' ? value : null
    }
    function handleClick(event: LayerEvent) {
      const id = idOf(event)
      if (id !== null) latest.current.onSelect(id)
    }
    function handleMove(event: LayerEvent) {
      const id = idOf(event)
      if (id === null) return
      map.getCanvas().style.cursor = 'pointer'
      if (id !== hovered) {
        clearHover()
        hovered = id
        map.setFeatureState({ source: layerId, id }, { hover: true })
        const properties = propertiesRef.current.get(id)
        const html = properties ? latest.current.tooltipFor?.(properties) : undefined
        if (html) popup.setLngLat(event.lngLat).setHTML(html).addTo(map)
        else popup.remove()
      } else {
        popup.setLngLat(event.lngLat)
      }
    }
    function handleLeave() {
      map.getCanvas().style.cursor = ''
      clearHover()
      popup.remove()
    }
    targets.forEach((target) => {
      map.on('click', target, handleClick)
      map.on('mousemove', target, handleMove)
      map.on('mouseleave', target, handleLeave)
    })

    return () => {
      targets.forEach((target) => {
        map.off('click', target, handleClick)
        map.off('mousemove', target, handleMove)
        map.off('mouseleave', target, handleLeave)
      })
      popup.remove()
      setContainerAttribute(map, `data-${layerId}-features`, '0')
      setContainerAttribute(map, `data-selected-${layerId}`, '')
      removeLayers(map, [selectedLineId, lineId, extrudeId, fillId], layerId)
    }
  }, [map, layerId, styleVersion, extrudable])

  useEffect(() => {
    setSourceData(map, layerId, baked)
    setContainerAttribute(map, `data-selected-${layerId}`, selectedId ?? '')
  }, [map, layerId, baked, selectedId, styleVersion])

  useEffect(() => {
    const fillId = `${layerId}-fill`
    const extrudeId = `${layerId}-extrude`
    if (map.getLayer(fillId)) map.setLayoutProperty(fillId, 'visibility', extruded ? 'none' : 'visible')
    if (map.getLayer(extrudeId)) map.setLayoutProperty(extrudeId, 'visibility', extruded ? 'visible' : 'none')
  }, [map, layerId, extruded, styleVersion])

  useEffect(() => {
    const id = `${layerId}-selected`
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', raiseSelected ? 'visible' : 'none')
  }, [map, layerId, raiseSelected, styleVersion])

  useEffect(() => {
    if (!selectedId || !fitSelected) return
    const feature = data.features.find((item) => latest.current.getId(item.properties) === selectedId) as Feature<Polygon | MultiPolygon> | undefined
    if (!feature) return
    const wide = map.getContainer().clientWidth >= 768
    map.fitBounds(boundsOf(feature), {
      padding: wide ? { left: 290, top: 40, right: 350, bottom: 40 } : { left: 20, top: 140, right: 20, bottom: 260 },
      maxZoom: 9,
    })
  }, [data, map, selectedId, fitSelected])

  return null
}
