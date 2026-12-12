import type { ReactNode } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'

const VIETNAM_CENTER: [number, number] = [16.2, 107.2]
const VIETNAM_BOUNDS: [[number, number], [number, number]] = [
  [6, 100],
  [25, 115],
]

interface ProvinceMapProps {
  children?: ReactNode
}

export default function ProvinceMap({ children }: ProvinceMapProps) {
  return (
    <MapContainer
      center={VIETNAM_CENTER}
      zoom={6}
      minZoom={5}
      maxZoom={12}
      maxBounds={VIETNAM_BOUNDS}
      maxBoundsViscosity={0.8}
      scrollWheelZoom
      className="h-full w-full rounded-2xl"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      {children}
    </MapContainer>
  )
}
