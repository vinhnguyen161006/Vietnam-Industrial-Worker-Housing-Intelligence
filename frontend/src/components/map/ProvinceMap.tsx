import type { ReactNode } from 'react'
import { MapContainer, TileLayer, ZoomControl } from 'react-leaflet'

const VIETNAM_CENTER: [number, number] = [16.2, 106.5]
const VIETNAM_BOUNDS: [[number, number], [number, number]] = [
  [6, 98],
  [25, 117],
]
const ATTRIBUTION =
  'Nền: Esri · KCN: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Ranh giới: MIT · Dân số xã: WorldPop (CC BY 4.0)'

export default function ProvinceMap({ children }: { children?: ReactNode }) {
  return (
    <MapContainer
      center={VIETNAM_CENTER}
      zoom={6}
      minZoom={5}
      maxZoom={13}
      maxBounds={VIETNAM_BOUNDS}
      maxBoundsViscosity={0.8}
      scrollWheelZoom
      zoomControl={false}
      className="h-full w-full"
    >
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        attribution={ATTRIBUTION}
        maxZoom={16}
      />
      <ZoomControl position="bottomleft" />
      {children}
    </MapContainer>
  )
}
