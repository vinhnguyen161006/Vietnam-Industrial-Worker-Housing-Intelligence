export interface PathStyle {
  color?: string
  weight?: number
  fillColor?: string
  fillOpacity?: number
}

export const VIETNAM_CENTER: [number, number] = [106.5, 16.2]
export const VIETNAM_BOUNDS: [[number, number], [number, number]] = [
  [98, 6],
  [117, 25],
]
export const INITIAL_ZOOM = 5
export const MIN_ZOOM = 4
export const MAX_ZOOM = 12
export const BASEMAP_STYLE = 'wemap://osm-bright/style.json'
export const ATTRIBUTION = 'KCN: © OpenStreetMap · Ranh giới: MIT · Dân số xã: WorldPop (CC BY 4.0) · Chỉ đường: WeMap, GraphHopper'
