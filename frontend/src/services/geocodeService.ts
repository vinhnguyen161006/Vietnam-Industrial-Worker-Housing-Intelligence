const GEOCODE_URL = 'https://apis.wemap.asia/geocode-1/search'
const ACCESS_TOKEN = import.meta.env.VITE_WEMAP_ACCESS_TOKEN as string | undefined

export interface PlaceHit {
  label: string
  lng: number
  lat: number
}

interface WemapGeocodeResponse {
  features?: { geometry: { coordinates: [number, number] }; properties: { label?: string; name?: string } }[]
}

export async function searchPlaces(text: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  if (!ACCESS_TOKEN) throw new Error('Thiếu khóa truy cập WeMap')
  const params = new URLSearchParams({ text, size: '5', lang: 'vi', countries: 'vn', key: ACCESS_TOKEN })
  const response = await fetch(`${GEOCODE_URL}?${params.toString()}`, { signal })
  if (!response.ok) throw new Error(`Không tìm được địa điểm (HTTP ${response.status})`)
  const body = (await response.json()) as WemapGeocodeResponse
  return (body.features ?? [])
    .map((feature) => ({
      label: feature.properties.label ?? feature.properties.name ?? '',
      lng: feature.geometry.coordinates[0],
      lat: feature.geometry.coordinates[1],
    }))
    .filter((place) => place.label !== '')
}
