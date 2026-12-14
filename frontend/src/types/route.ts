export interface LatLng {
  lat: number
  lng: number
}

export interface NearestPark {
  commune_code: string
  commune_name: string
  park_code: string
  park_name: string
  straight_m: number
  commune: LatLng
  park: LatLng
}

export interface RoadRoute {
  distanceM: number
  durationS: number
  coordinates: [number, number][]
}

export interface RouteResult {
  communeCode: string
  parkName: string
  straightM: number
  road: RoadRoute
}
