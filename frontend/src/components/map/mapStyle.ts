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
export const MIN_ZOOM = 8
export const MAX_ZOOM = 18
export const BASEMAP_STYLE = 'wemap://osm-bright/style.json'
export const FALLBACK_STYLE = {
  version: 8 as const,
  name: 'fallback',
  sources: {},
  layers: [{ id: 'background', type: 'background' as const, paint: { 'background-color': '#eef1f5' } }],
}
export const ATTRIBUTION = 'WeMap · © OpenStreetMap (ODbL) · BQL các KCN Đồng Nai · Ranh giới: MIT · Bộ Nội vụ, WorldPop (CC BY 4.0)'
