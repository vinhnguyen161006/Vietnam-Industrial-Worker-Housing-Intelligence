import type { LineString } from 'geojson'
import { useMemo } from 'react'

import type { LatLng } from '../../types/market'
import LineLayer from './LineLayer'
import MapClickPicker from './MapClickPicker'
import SiteMarker from './SiteMarker'

const COLOR = '#7c3aed'

export default function MeasureTool({ points, onAdd }: { points: LatLng[]; onAdd: (point: LatLng) => void }) {
  const line = useMemo<LineString>(() => ({ type: 'LineString', coordinates: points.map((point) => [point.lng, point.lat]) }), [points])
  return (
    <>
      <MapClickPicker enabled onPick={onAdd} />
      {points.length > 1 && <LineLayer id="measure" line={line} color={COLOR} />}
      {points.map((point, index) => (
        <SiteMarker key={index} point={point} label={String(index + 1)} color={COLOR} />
      ))}
    </>
  )
}
