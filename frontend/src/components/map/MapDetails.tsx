import { type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'

import { useAsync } from '../../hooks/useAsync'
import { fetchCompany, fetchPoi, fetchRoad } from '../../services/marketService'
import { fetchCommuneStats } from '../../services/platformService'
import { formatArea, formatDate, formatDecimal, formatInteger } from '../../utils/format'
import {
  CONFIDENCE_LABELS,
  INDUSTRY_LABELS,
  LOCATION_TYPE_LABELS,
  ORIGIN_LABELS,
  POI_GROUP_LABELS,
  PRECISION_LABELS,
  ROAD_CLASS_LABELS,
  UNIT_TYPE_LABELS,
} from '../../utils/labels'
import StatusPanel from '../common/StatusPanel'
import type { PlacePoint } from './PlaceMarker'

export type Selection = { kind: 'commune' | 'poi' | 'company' | 'road'; id: string }

interface MapDetailsProps {
  selection: Selection
  onClose: () => void
  onPlace: (place: PlacePoint | null) => void
  picked: string[]
  onPick: (code: string) => void
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink-100 py-1.5 text-sm last:border-b-0">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-ink-900">{children}</dd>
    </div>
  )
}

function SourceRows({ name, url, date, level, verified }: { name: string; url: string; date: string; level: string; verified: string | null }) {
  return (
    <>
      <Row label="Nguồn">
        {url.startsWith('http') ? (
          <a href={url} target="_blank" rel="noreferrer" className="text-brand-600 underline">
            {name}
          </a>
        ) : (
          name
        )}
      </Row>
      <Row label="Ngày cập nhật">{formatDate(date)}</Row>
      <Row label="Mức tin cậy">{CONFIDENCE_LABELS[level] ?? level}</Row>
      <Row label="Kiểm chứng">{verified ? formatDate(verified) : 'Chưa kiểm chứng'}</Row>
    </>
  )
}

function CountList({ counts, labels }: { counts: Record<string, number>; labels: Record<string, string> }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
  if (entries.length === 0) return <p className="py-2 text-sm text-ink-500">Chưa có dữ liệu</p>
  return (
    <dl>
      {entries.map(([code, count]) => (
        <Row key={code} label={labels[code] ?? code}>
          {formatInteger(count)}
        </Row>
      ))}
    </dl>
  )
}

const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'population', label: 'Dân số' },
  { key: 'poi', label: 'Điểm quan tâm' },
  { key: 'business', label: 'Doanh nghiệp' },
] as const

function CommuneDetails({ code, picked, onPick }: { code: string; picked: string[]; onPick: (code: string) => void }) {
  const stats = useAsync(() => fetchCommuneStats(code), [code], true)
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('overview')
  if (stats.loading && !stats.data) return <StatusPanel compact>Đang tải...</StatusPanel>
  if (stats.error || !stats.data) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: stats.reload }}>
        {stats.error ?? 'Không có dữ liệu'}
      </StatusPanel>
    )
  }
  const item = stats.data
  const isPicked = picked.includes(code)
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold text-ink-900">{item.commune_name}</h2>
        <p className="text-xs text-ink-500">
          {UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type} · mã {code}
        </p>
      </div>
      <div role="tablist" aria-label="Thông tin xã, phường" className="flex flex-wrap gap-1">
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            role="tab"
            aria-selected={tab === entry.key}
            onClick={() => setTab(entry.key)}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${tab === entry.key ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && (
          <dl>
            <Row label="Dân số">{item.population === null ? '—' : formatInteger(item.population)}</Row>
            <Row label="Diện tích">{formatArea(item.area_km2)}</Row>
            <Row label="Mật độ">{item.density === null ? '—' : `≈${formatInteger(item.density)} người/km²`}</Row>
            <Row label="Điểm quan tâm">{formatInteger(item.poi_total)}</Row>
            <Row label="Doanh nghiệp">{formatInteger(item.company_total)}</Row>
            <Row label="Khu công nghiệp">{formatInteger(item.parks)}</Row>
            <Row label="Chiều dài đường">{formatDecimal(item.road_km_total)} km</Row>
          </dl>
        )}
        {tab === 'population' && (
          <dl>
            <Row label="Dân số">{item.population === null ? '—' : formatInteger(item.population)}</Row>
            <Row label="Năm">{item.population_year ?? '—'}</Row>
            <Row label="Mật độ">{item.density === null ? '—' : `≈${formatInteger(item.density)} người/km²`}</Row>
            <Row label="Nguồn">Bộ Nội vụ, Công văn 2896/BNV-CQĐP (quy mô dân số 31/12/2024)</Row>
          </dl>
        )}
        {tab === 'poi' && <CountList counts={item.poi_counts} labels={POI_GROUP_LABELS} />}
        {tab === 'business' && (
          <>
            <CountList counts={item.company_counts} labels={INDUSTRY_LABELS} />
            <p className="mt-1 text-xs text-ink-500">{formatDecimal(item.companies_per_km2)} doanh nghiệp/km²</p>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onPick(code)}
          aria-pressed={isPicked}
          className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50"
        >
          {isPicked ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
        </button>
        <Link to={`/compare?communes=${code}`} className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700">
          Xem phân tích đầy đủ
        </Link>
      </div>
    </div>
  )
}

function PoiDetails({ id, onPlace }: { id: number; onPlace: MapDetailsProps['onPlace'] }) {
  const poi = useAsync(
    async () => {
      const result = await fetchPoi(id)
      onPlace({ lat: result.latitude, lng: result.longitude, label: result.name ?? '' })
      return result
    },
    [id],
    true,
  )
  if (poi.loading && !poi.data) return <StatusPanel compact>Đang tải...</StatusPanel>
  if (poi.error || !poi.data) return <StatusPanel compact tone="error">{poi.errorStatus === 404 ? 'Không tìm thấy điểm này' : (poi.error ?? 'Không có dữ liệu')}</StatusPanel>
  const item = poi.data
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-ink-900">{item.name ?? 'Chưa có tên'}</h2>
      <dl>
        <Row label="Nhóm">{POI_GROUP_LABELS[item.category]}</Row>
        <Row label="Loại">{item.subtype.replace(/_/g, ' ')}</Row>
        <Row label="Xã, phường">{item.commune_name ?? '—'}</Row>
        <Row label="Tọa độ">
          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
        </Row>
        <SourceRows name={item.source_name} url={item.source_url} date={item.source_date} level={item.confidence_level} verified={item.verified_at} />
      </dl>
    </div>
  )
}

function CompanyDetails({ id, onPlace }: { id: number; onPlace: MapDetailsProps['onPlace'] }) {
  const company = useAsync(
    async () => {
      const result = await fetchCompany(id)
      onPlace({ lat: result.latitude, lng: result.longitude, label: result.name })
      return result
    },
    [id],
    true,
  )
  if (company.loading && !company.data) return <StatusPanel compact>Đang tải...</StatusPanel>
  if (company.error || !company.data) return <StatusPanel compact tone="error">{company.errorStatus === 404 ? 'Không tìm thấy doanh nghiệp này' : (company.error ?? 'Không có dữ liệu')}</StatusPanel>
  const item = company.data
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-ink-900">{item.name}</h2>
      <dl>
        <Row label="Ngành">{INDUSTRY_LABELS[item.industry_code]}</Row>
        {item.industry && <Row label="Mô tả">{item.industry}</Row>}
        <Row label="Địa chỉ">{item.address ?? '—'}</Row>
        <Row label="Mã số thuế">{item.tax_code ?? '—'}</Row>
        <Row label="Loại địa điểm">{LOCATION_TYPE_LABELS[item.location_type]}</Row>
        <Row label="Độ chính xác vị trí">{PRECISION_LABELS[item.location_precision]}</Row>
        <Row label="Xã, phường">{item.commune_name ?? '—'}</Row>
        <Row label="Khu công nghiệp">{item.park_code ?? '—'}</Row>
        <Row label="Nhập bởi">{ORIGIN_LABELS[item.origin]}</Row>
        <SourceRows name={item.source_name} url={item.source_url} date={item.source_date} level={item.confidence_level} verified={item.verified_at} />
      </dl>
      {item.location_precision === 'park' && <p className="text-xs text-ink-500">Điểm trên bản đồ là vị trí khu công nghiệp, không phải địa chỉ nhà máy.</p>}
    </div>
  )
}

function RoadDetails({ id, onPlace }: { id: number; onPlace: MapDetailsProps['onPlace'] }) {
  const road = useAsync(
    async () => {
      const result = await fetchRoad(id)
      onPlace({ lat: result.centroid.lat, lng: result.centroid.lng, label: result.name ?? '' })
      return result
    },
    [id],
    true,
  )
  if (road.loading && !road.data) return <StatusPanel compact>Đang tải...</StatusPanel>
  if (road.error || !road.data) return <StatusPanel compact tone="error">{road.errorStatus === 404 ? 'Không tìm thấy đường này' : (road.error ?? 'Không có dữ liệu')}</StatusPanel>
  const item = road.data
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-ink-900">{item.name ?? 'Đường chưa có tên'}</h2>
      <dl>
        <Row label="Cấp đường">{ROAD_CLASS_LABELS[item.road_class]}</Row>
        <Row label="Số hiệu">{item.ref ?? '—'}</Row>
        <Row label="Chiều dài đoạn">{item.length_m === null ? '—' : `${formatInteger(item.length_m)} m`}</Row>
        <Row label="Đi qua">{item.communes.length === 0 ? '—' : item.communes.join(', ')}</Row>
        <SourceRows name={item.source_name} url={item.source_url} date={item.source_date} level="C" verified={null} />
      </dl>
    </div>
  )
}

export default function MapDetails({ selection, onClose, onPlace, picked, onPick }: MapDetailsProps) {
  return (
    <aside
      aria-label="Thông tin chi tiết"
      className="absolute inset-x-3 bottom-3 z-[1000] max-h-[55%] overflow-y-auto rounded-xl bg-white/95 p-4 shadow-lg backdrop-blur md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-80"
    >
      <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="absolute right-2 top-2 rounded-md px-2 py-1 text-ink-500 hover:bg-ink-50">
        ✕
      </button>
      {selection.kind === 'commune' && <CommuneDetails code={selection.id} picked={picked} onPick={onPick} />}
      {selection.kind === 'poi' && <PoiDetails id={Number(selection.id)} onPlace={onPlace} />}
      {selection.kind === 'company' && <CompanyDetails id={Number(selection.id)} onPlace={onPlace} />}
      {selection.kind === 'road' && <RoadDetails id={Number(selection.id)} onPlace={onPlace} />}
    </aside>
  )
}
