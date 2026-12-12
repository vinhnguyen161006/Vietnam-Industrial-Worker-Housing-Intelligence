import type { LatLngExpression } from 'leaflet'
import { Link } from 'react-router-dom'
import { Popup } from 'react-leaflet'

import { useAsync } from '../../hooks/useAsync'
import { fetchProvince } from '../../services/provinceService'
import type { ProvinceDetail } from '../../types/province'
import { formatArea, formatDecimal, formatInteger } from '../../utils/format'

interface ProvincePopupProps {
  provinceCode: string
  position: LatLngExpression
  onClose: () => void
}

export default function ProvincePopup({ provinceCode, position, onClose }: ProvincePopupProps) {
  const detail = useAsync(() => fetchProvince(provinceCode), [provinceCode])

  return (
    <Popup
      position={position}
      minWidth={260}
      maxWidth={320}
      eventHandlers={{ remove: onClose }}
    >
      {detail.loading && <p className="text-sm text-slate-500">Loading province data...</p>}
      {detail.error && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-red-600">Could not load province data: {detail.error}</p>
          <button
            type="button"
            onClick={detail.reload}
            className="w-fit rounded-md bg-accent-600 px-3 py-1 text-xs font-medium text-white hover:bg-accent-500"
          >
            Retry
          </button>
        </div>
      )}
      {detail.data && <ProvinceFacts province={detail.data} />}
    </Popup>
  )
}

function ProvinceFacts({ province }: { province: ProvinceDetail }) {
  const isMock = province.population_source?.data_status === 'mock' || province.geometry_source.data_status === 'mock'
  return (
    <div className="text-sm text-slate-800">
      <h3 className="font-semibold text-slate-900">{province.province_name}</h3>
      <p className="text-xs text-slate-500">
        {province.province_name_en} · code {province.province_code} · {province.unit_type}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-slate-500">Population</dt>
        <dd className="text-right font-medium">{formatInteger(province.population)}</dd>
        <dt className="text-slate-500">Area</dt>
        <dd className="text-right font-medium">{formatArea(province.area_km2)}</dd>
        <dt className="text-slate-500">Density</dt>
        <dd className="text-right font-medium">{formatDecimal(province.population_density)} people/km²</dd>
        <dt className="text-slate-500">Statistical year</dt>
        <dd className="text-right font-medium">{province.statistical_year ?? '—'}</dd>
        <dt className="text-slate-500">Administrative version</dt>
        <dd className="text-right font-medium">{province.administrative_version}</dd>
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        Population source: {province.population_source?.source_name ?? 'none'}
        {province.population_source && ` (${province.population_source.data_status})`}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Boundary source: {province.geometry_source.source_name} ({province.geometry_source.data_status})
      </p>
      {isMock && <p className="mt-2 text-xs font-semibold text-amber-700">MOCK DATA: not official</p>}
      <Link
        to={`/provinces/${province.province_code}`}
        className="mt-3 inline-block rounded-md bg-accent-600 px-3 py-1 text-xs font-medium text-white! no-underline hover:bg-accent-500"
      >
        View details
      </Link>
    </div>
  )
}
