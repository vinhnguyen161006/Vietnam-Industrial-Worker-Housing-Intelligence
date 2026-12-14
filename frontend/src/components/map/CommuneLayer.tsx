import type { CommuneFeatureCollection, CommuneFeatureProperties } from '../../types/commune'
import BoundaryLayer from './BoundaryLayer'
import type { PathStyle } from './mapStyle'

interface CommuneLayerProps {
  data: CommuneFeatureCollection
  selectedCode: string | null
  onSelect: (code: string) => void
  styleFor: (properties: CommuneFeatureProperties, selected: boolean) => PathStyle
  tooltipFor?: (properties: CommuneFeatureProperties) => string
  extrudeBy: (properties: CommuneFeatureProperties) => number | null
  extruded: boolean
}

export default function CommuneLayer({ data, selectedCode, onSelect, styleFor, tooltipFor, extrudeBy, extruded }: CommuneLayerProps) {
  return (
    <BoundaryLayer
      layerId="communes"
      data={data}
      getId={(item) => item.commune_code}
      selectedId={selectedCode}
      onSelect={onSelect}
      styleFor={styleFor}
      tooltipFor={tooltipFor}
      fitSelected={false}
      extrudeBy={extrudeBy}
      extruded={extruded}
    />
  )
}
