import type { Polygon } from 'geojson'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'

import { useAsync } from '../../hooks/useAsync'
import { useCommuneOptions } from '../../hooks/useCommuneOptions'
import { fetchSuggestions } from '../../services/platformService'
import type { SuggestedSite } from '../../types/platform'
import { formatDecimal, formatInteger } from '../../utils/format'
import { DEFAULT_TARGET_GROUP } from '../../utils/gapText'
import { ROAD_CLASS_LABELS } from '../../utils/labels'
import { formatSite, TRAVEL_PARAM, useSites } from '../../utils/sites'
import StatusPanel from '../common/StatusPanel'
import FitBounds from '../map/FitBounds'
import SiteMarker from '../map/SiteMarker'
import ToolShell, { mapPadding, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import { TargetGroupSelect } from './controls'

const DEFAULT_COMMUNE = '26041'
const SELECT_CLASS = 'rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900'

export function suggestionReasons(site: SuggestedSite, reach: number): string[] {
  return [
    `Trong ${reach} m có ${formatInteger(site.attractors)} trường, cơ sở y tế, trạm, ngân hàng, cơ quan${site.companies > 0 ? ` và ${formatInteger(site.companies)} doanh nghiệp` : ''}.`,
    site.road_m === 0 ? 'Nằm ngay trên đường liên xã trở lên.' : `Cách đường liên xã trở lên ≈${formatInteger(site.road_m)} m.`,
    site.existing === 0 ? 'Chưa ghi nhận điểm cùng loại.' : `Đã có ${formatInteger(site.existing)} điểm cùng loại.`,
  ]
}

export function suggestionShapes(sites: SuggestedSite[]): Polygon[] {
  if (sites.length === 0) return []
  return [{ type: 'Polygon', coordinates: [sites.flatMap(({ point }) => [[point.lng - 0.004, point.lat - 0.004], [point.lng + 0.004, point.lat + 0.004]])] }]
}

export default function SuggestTool({ onTool }: MapToolProps) {
  const { params, setParam } = useSites(TRAVEL_PARAM)
  const padding = useMemo(mapPadding, [])
  const communes = useCommuneOptions()
  const commune = params.get('commune') ?? DEFAULT_COMMUNE
  const group = params.get('group') ?? DEFAULT_TARGET_GROUP
  const result = useAsync(() => fetchSuggestions(commune, group), [commune, group], true)
  const data = result.data
  const sites = result.error ? [] : (data?.sites ?? [])
  const shapes = useMemo(() => suggestionShapes(data?.sites ?? []), [data])

  function siteLink(site: SuggestedSite, key: 'a' | 'b') {
    const next = new URLSearchParams(params)
    ;['commune', 'group'].forEach((name) => next.delete(name))
    next.set('tool', 'sites')
    next.set(key, formatSite(site.point))
    return `/map?${next}`
  }

  const columns: Column<SuggestedSite>[] = [
    { key: 'rank', header: 'Hạng', value: (row) => row.rank, align: 'right' },
    { key: 'road', header: 'Đường', value: (row) => row.road_name ?? 'Chưa có tên', render: (row) => <span>{row.road_name ?? 'Chưa có tên'}<span className="block text-xs text-ink-500">{ROAD_CLASS_LABELS[row.road_class]}</span></span> },
    { key: 'score', header: 'Điểm', value: (row) => row.score, align: 'right', render: (row) => formatDecimal(row.score) },
    { key: 'why', header: 'Vì sao?', value: (row) => suggestionReasons(row, data?.reach_m ?? 400).join(' '), render: (row) => <ul className="list-disc pl-4">{suggestionReasons(row, data?.reach_m ?? 400).map((line) => <li key={line}>{line}</li>)}</ul> },
    { key: 'point', header: 'Tọa độ', value: (row) => formatSite(row.point) },
    {
      key: 'use',
      header: 'Dùng làm',
      value: () => null,
      render: (row) => (
        <span className="flex gap-3 whitespace-nowrap font-medium text-brand-600">
          <Link to={siteLink(row, 'a')} aria-label={`Dùng gợi ý ${row.rank} làm vị trí A`} className="hover:underline">Vị trí A</Link>
          <Link to={siteLink(row, 'b')} aria-label={`Dùng gợi ý ${row.rank} làm vị trí B`} className="hover:underline">Vị trí B</Link>
        </span>
      ),
    },
  ]

  return (
    <>
      {sites.map((site) => (
        <SiteMarker key={`${site.rank}-${site.point.lat}`} point={site.point} label={String(site.rank)} color="#1b4a33" />
      ))}
      <FitBounds shapes={shapes} padding={padding} />
      <ToolShell
        title="Gợi ý địa điểm"
        onClose={() => onTool(null)}
        onReset={() => setParam('group', null)}
        drawer={data && sites.length > 0 && <DataTable title={`Nơi nên đến xem trước ở ${data.commune_name}`} columns={columns} rows={sites} rowKey={(row) => String(row.rank)} fileName="goi-y-dia-diem.csv" searchable={false} />}
      >
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
          Xã, phường (hoặc bấm trên bản đồ)
          <select value={commune} onChange={(event) => setParam('commune', event.target.value)} className={SELECT_CLASS}>
            {(communes.options.length > 0 ? communes.options : [{ value: commune, label: data?.commune_name ?? 'Đang tải...' }]).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <TargetGroupSelect value={group} onChange={(value) => setParam('group', value)} />
        {result.loading && <p className="text-ink-500">Đang tính...</p>}
        {result.error && (
          <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: result.reload }}>
            Không tính được gợi ý: {result.error}
          </StatusPanel>
        )}
        {data && sites.length === 0 && <p>{data.insufficient ? `${data.commune_name} có dưới 100 điểm quan tâm, chưa đủ dữ liệu để gợi ý.` : `Không có nơi nào trên đường của ${data.commune_name} đủ dữ liệu để so sánh.`}</p>}
        {data && !result.loading && !data.insufficient && <p className="text-xs text-ink-600">So sánh {formatInteger(data.candidates)} điểm trên đường</p>}
        {data && sites.length > 0 && (
          <ol aria-label="Nơi nên đến xem trước" className="flex flex-col gap-3">
            {sites.map((site) => (
              <li key={site.rank} className="border-t border-ink-100 pt-2">
                <p className="flex justify-between gap-2 font-medium text-ink-900">
                  <span className="min-w-0 break-words">
                    {site.rank}. {site.road_name ?? `Đường chưa có tên (${ROAD_CLASS_LABELS[site.road_class].toLowerCase()})`}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatDecimal(site.score)} điểm</span>
                </p>
                <ul className="list-disc pl-4 text-xs text-ink-600">
                  {suggestionReasons(site, data.reach_m).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <span className="mt-1 flex gap-3 text-xs font-medium text-brand-600">
                  <button type="button" aria-label={`Xem quanh gợi ý ${site.rank}`} onClick={() => onTool('reach', site.point)} className="hover:underline">
                    Xem quanh đây
                  </button>
                  <button type="button" aria-label={`Chỉ đường đến gợi ý ${site.rank}`} onClick={() => onTool('route', site.point)} className="hover:underline">
                    Chỉ đường đến đây
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </ToolShell>
    </>
  )
}
