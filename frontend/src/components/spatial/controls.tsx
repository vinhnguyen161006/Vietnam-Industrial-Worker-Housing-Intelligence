import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useAsync } from '../../hooks/useAsync'
import { fetchParks } from '../../services/parkService'
import { fetchTargetGroups } from '../../services/platformService'
import type { LatLng } from '../../types/market'
import { quantileBreaks } from '../../utils/classify'
import { FOCUS_PROVINCE } from '../../utils/focus'
import { reportLink, sitesOnly, type SiteParam } from '../../utils/sites'
import { CHOROPLETH_CLASSES } from '../map/choropleth'
import ChoroplethLegend from '../map/ChoroplethLegend'
import type { MapFill, OpenTool } from '../map/ToolShell'

const LINK_CLASS = 'rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50'

export function PickedCommune({ name, value, onOpen }: { name: string; value: string; onOpen: () => void }) {
  return (
    <div role="status" className="flex flex-col items-start gap-1 rounded-lg bg-ink-50 px-3 py-2">
      <span className="font-medium text-ink-900">{name}</span>
      <span className="tabular-nums text-ink-700">{value}</span>
      <button type="button" onClick={onOpen} className="text-xs font-medium text-brand-600 hover:underline">
        Xem chi tiết xã, phường
      </button>
    </div>
  )
}

export function FillLegend({ fill }: { fill: MapFill }) {
  const values = Object.values(fill.values).filter((value): value is number => value !== null)
  return <ChoroplethLegend title={fill.title} breaks={quantileBreaks(values, CHOROPLETH_CLASSES)} hasNoData={false} ramp={fill.ramp} format={fill.format} />
}

export function ClearSite({ site, name, onClear }: { site: SiteParam; name: string; onClear: () => void }) {
  if (!site.raw) return null
  return (
    <button type="button" aria-label={`Xóa ${name.toLowerCase()}`} onClick={onClear} className="ml-auto text-xs text-ink-500 hover:text-ink-900">
      Xóa
    </button>
  )
}

export function ParkSelect({ onChoose }: { onChoose: (point: LatLng) => void }) {
  const parks = useAsync(() => fetchParks(FOCUS_PROVINCE), [])
  const items = parks.data?.items ?? []
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
      Hoặc chọn khu công nghiệp
      <select
        value=""
        onChange={(event) => {
          const park = items.find((item) => item.park_code === event.target.value)
          if (park) onChoose({ lat: park.latitude, lng: park.longitude })
        }}
        className="w-full rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900"
      >
        <option value="">Chọn...</option>
        {items.map((park) => (
          <option key={park.park_code} value={park.park_code}>
            {park.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SiteLinks({ params, onTool }: { params: URLSearchParams; onTool: OpenTool }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => onTool('sites')} className={LINK_CLASS}>
        So sánh 2 vị trí
      </button>
      <button type="button" onClick={() => onTool('plans')} className={LINK_CLASS}>
        Lưu phương án
      </button>
      <Link to={reportLink(sitesOnly(params))} className={LINK_CLASS}>
        Xuất báo cáo
      </Link>
    </div>
  )
}

export function Button({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${active ? 'bg-brand-600 text-white' : 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50'}`}
    >
      {children}
    </button>
  )
}

export function TargetGroupSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const groups = useAsync(fetchTargetGroups, [])
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
      Loại điểm cần mở
      <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900">
        {(groups.data ?? [{ code: value, label: groups.error ? 'Không tải được danh sách' : 'Đang tải...' }]).map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ReportLink({ to }: { to: string }) {
  return (
    <Link to={to} className="self-start rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
      Xuất báo cáo
    </Link>
  )
}
