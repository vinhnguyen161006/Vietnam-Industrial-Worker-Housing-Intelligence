import type { DatasetMeta as DatasetMetaData } from '../../types/population'

interface DatasetMetaProps {
  meta: DatasetMetaData
}

export default function DatasetMeta({ meta }: DatasetMetaProps) {
  const sourceNames = meta.sources.map((source) => `${source.source_name} (${source.data_status})`)
  return (
    <div className="mt-3 flex flex-col gap-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
      <p>
        Source: {sourceNames.length > 0 ? sourceNames.join('; ') : 'none'} · Statistical year {meta.statistical_year} ·
        Administrative version {meta.administrative_version}
      </p>
      <p>
        Units: population {meta.units.population} · area {meta.units.area} · density {meta.units.density}
        {meta.has_mock_data && <strong className="ml-2 font-semibold text-amber-700">MOCK DATA: not official</strong>}
      </p>
    </div>
  )
}
