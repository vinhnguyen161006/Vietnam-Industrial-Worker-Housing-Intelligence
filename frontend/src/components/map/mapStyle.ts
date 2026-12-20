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
export const ATTRIBUTION = 'Đường, điểm quan tâm, KCN: © OpenStreetMap (ODbL) · Doanh nghiệp: BQL các KCN Đồng Nai · Ranh giới: MIT · Dân số xã: WorldPop (CC BY 4.0) · Bản đồ nền: WeMap'
