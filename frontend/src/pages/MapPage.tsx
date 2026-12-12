import type { PathOptions } from 'leaflet'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import BoundaryLayer from '../components/map/BoundaryLayer'
import ProvinceMap from '../components/map/ProvinceMap'
import ProvincePopup from '../components/map/ProvincePopup'
import StatusPanel from '../components/common/StatusPanel'
import { useAsync } from '../hooks/useAsync'
import { fetchDataSources } from '../services/dataSourceService'
import { fetchProvinceGeoJson } from '../services/provinceService'

const SELECTED_STYLE: PathOptions = { color: '#0f766e', weight: 2, fillColor: '#0d9488', fillOpacity: 0.55 }
const DEFAULT_STYLE: PathOptions = { color: '#1e3a5f', weight: 1, fillColor: '#93c5fd', fillOpacity: 0.25 }

function styleFor(selected: boolean): PathOptions {
  return selected ? SELECTED_STYLE : DEFAULT_STYLE
}

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedCode = searchParams.get('province')
  const boundaries = useAsync(fetchProvinceGeoJson, [])
  const sources = useAsync(fetchDataSources, [])

  const [closedCode, setClosedCode] = useState<string | null>(null)

  const selectProvince = useCallback(
    (code: string) => {
      setClosedCode(null)
      setSearchParams({ province: code })
    },
    [setSearchParams],
  )

  if (boundaries.loading) {
    return <StatusPanel>Loading province boundaries...</StatusPanel>
  }

  if (boundaries.error) {
    return (
      <StatusPanel tone="error" action={{ label: 'Retry', onClick: boundaries.reload }}>
        Could not load province boundaries: {boundaries.error}
      </StatusPanel>
    )
  }

  const collection = boundaries.data
  if (!collection || collection.features.length === 0) {
    return <StatusPanel>No boundary data. Run the data import.</StatusPanel>
  }

  const selected = collection.features.find((feature) => feature.properties.province_code === selectedCode)
  const sourceNames = (sources.data ?? []).map((source) => source.source_name)

  return (
    <section className="flex flex-col gap-3">
      <div className="h-[calc(100vh-12rem)] min-h-[480px]">
        <ProvinceMap>
          <BoundaryLayer
            data={collection}
            getId={(properties) => properties.province_code}
            selectedId={selectedCode}
            onSelect={selectProvince}
            styleFor={styleFor}
          />
          {selected && closedCode !== selected.properties.province_code && (
            <ProvincePopup
              key={selected.properties.province_code}
              provinceCode={selected.properties.province_code}
              position={[selected.properties.label_point.lat, selected.properties.label_point.lng]}
              onClose={() => setClosedCode(selected.properties.province_code)}
            />
          )}
        </ProvinceMap>
      </div>
      <p className="text-xs text-slate-500">
        CRS: EPSG:4326 (WGS84). {collection.features.length} provinces.
        {sourceNames.length > 0 && ` Sources: ${sourceNames.join('; ')}.`}
      </p>
    </section>
  )
}
