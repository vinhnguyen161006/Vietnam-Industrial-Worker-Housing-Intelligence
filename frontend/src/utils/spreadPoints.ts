import type { FeatureCollection, Point } from 'geojson'

const METRES_PER_DEGREE = 111320
const SPACING_METRES = 30
const GOLDEN_ANGLE = 2.399963

export function spreadStacked<P extends object>(data: FeatureCollection<Point, P>): FeatureCollection<Point, P> {
  const stacks = new Map<string, number>()
  const features = data.features.map((feature) => {
    const [lng, lat] = feature.geometry.coordinates
    const key = `${lng.toFixed(6)},${lat.toFixed(6)}`
    const index = stacks.get(key) ?? 0
    stacks.set(key, index + 1)
    if (index === 0) return feature
    const distance = SPACING_METRES * Math.sqrt(index)
    const angle = index * GOLDEN_ANGLE
    const dLat = (distance * Math.sin(angle)) / METRES_PER_DEGREE
    const dLng = (distance * Math.cos(angle)) / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180))
    return { ...feature, geometry: { ...feature.geometry, coordinates: [lng + dLng, lat + dLat] } }
  })
  return { ...data, features }
}
