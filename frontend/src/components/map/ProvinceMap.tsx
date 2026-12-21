import { type ReactNode, useEffect, useRef, useState } from 'react'

import StatusPanel from '../common/StatusPanel'
import { MapContext, StyleVersionContext } from './MapContext'
import { hideBasemapLabels } from './mapLayerUtils'
import { FOCUS_BOUNDS, FOCUS_CENTER, FOCUS_MAX_BOUNDS } from '../../utils/focus'
import { ATTRIBUTION, BASEMAP_STYLE, MAX_ZOOM, MIN_ZOOM } from './mapStyle'
import wemapgl, { type WemapMap } from './wemap'

const ACCESS_TOKEN = import.meta.env.VITE_WEMAP_ACCESS_TOKEN as string | undefined

function initialFailure(): string | null {
  if (!ACCESS_TOKEN) return 'Không tải được bản đồ nền: thiếu khóa truy cập WeMap.'
  if (!wemapgl.supported()) return 'Không tải được bản đồ nền: trình duyệt không hỗ trợ WebGL.'
  return null
}

interface ProvinceMapProps {
  children?: ReactNode
  compact?: boolean
  sidePadding?: boolean
}

export default function ProvinceMap({ children, compact = false, sidePadding = false }: ProvinceMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<WemapMap | null>(null)
  const [failure, setFailure] = useState<string | null>(initialFailure)
  const [styleVersion, setStyleVersion] = useState(0)

  useEffect(() => {
    if (failure || !container.current) return
    const instance = new wemapgl.Map({
      accessToken: ACCESS_TOKEN,
      container: container.current,
      style: BASEMAP_STYLE,
      center: FOCUS_CENTER,
      zoom: 8.3,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      maxBounds: FOCUS_MAX_BOUNDS,
      attributionControl: false,
    })
    let loaded = false
    instance.on('error', () => {
      if (!loaded) setFailure('Không tải được bản đồ nền. Kiểm tra khóa truy cập WeMap và kết nối mạng.')
    })
    instance.on('style.load', () => {
      hideBasemapLabels(instance)
      setStyleVersion((version) => version + 1)
    })
    instance.on('load', () => {
      loaded = true
      const wide = window.innerWidth >= 768
      const padding = compact
        ? 16
        : { top: 70, bottom: 70, left: sidePadding && wide ? 290 : 20, right: sidePadding && wide ? 340 : 20 }
      instance.fitBounds(FOCUS_BOUNDS, { padding, duration: 0 })
      instance.addControl(new wemapgl.NavigationControl({ showCompass: false }), 'bottom-left')
      if (!compact) {
        instance.addControl(new wemapgl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left')
        instance.addControl(new wemapgl.GeolocateControl({ showUserHeading: false }), 'bottom-left')
        instance.addControl(new wemapgl.FullscreenControl(), 'bottom-right')
        instance.addControl(new wemapgl.WeStyleSelector({ selectedId: 'osm-bright' }), 'bottom-right')
      }
      instance.addControl(new wemapgl.AttributionControl({ compact: false, customAttribution: ATTRIBUTION }), 'bottom-right')
      setMap(instance)
    })
    return () => {
      setMap(null)
      instance.remove()
    }
  }, [failure, compact, sidePadding])

  if (failure) return <StatusPanel tone="error">{failure}</StatusPanel>

  return (
    <div ref={container} data-testid="map" data-ready={map ? 'true' : 'false'} className="h-full w-full">
      {map && (
        <MapContext.Provider value={map}>
          <StyleVersionContext.Provider value={styleVersion}>{children}</StyleVersionContext.Provider>
        </MapContext.Provider>
      )}
    </div>
  )
}
