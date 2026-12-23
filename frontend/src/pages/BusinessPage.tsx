import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import BarList from '../components/charts/BarList'
import ChartFrame from '../components/charts/ChartFrame'
import FilterBar, { FilterSelect } from '../components/common/FilterBar'
import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import BusinessDeepDive from '../components/dashboard/BusinessDeepDive'
import ClusterLayer from '../components/map/ClusterLayer'
import CommuneValueMap from '../components/map/CommuneValueMap'
import HeatLayer from '../components/map/HeatLayer'
import DataTable, { type Column } from '../components/tables/DataTable'
import MatrixTable from '../components/tables/MatrixTable'
import { useAsync } from '../hooks/useAsync'
import { useCommuneOptions } from '../hooks/useCommuneOptions'
import { useUrlFilters } from '../hooks/useUrlFilters'
import { fetchCompanies, fetchCompanyGeoJson } from '../services/marketService'
import { fetchBusinessAnalytics } from '../services/platformService'
import { INDUSTRIES, type CompanyItem, type CompanyProperties, type IndustryCode } from '../types/market'
import { formatDecimal, formatInteger } from '../utils/format'
import { INDUSTRY_COLORS, INDUSTRY_LABELS, LOCATION_TYPE_LABELS, ORIGIN_LABELS } from '../utils/labels'

const KEYS = ['industry', 'commune', 'location_type', 'q'] as const
const COLOR: unknown[] = ['match', ['get', 'industry_code'], ...INDUSTRIES.flatMap((code) => [code, INDUSTRY_COLORS[code]]), '#94a3b8']
const DIRECTORY_LIMIT = 500

export default function BusinessPage() {
  const navigate = useNavigate()
  const filters = useUrlFilters(KEYS)
  const communes = useCommuneOptions()
  const [mode, setMode] = useState<'cluster' | 'heat'>('cluster')
  const industry = (filters.get('industry') || undefined) as IndustryCode | undefined
  const commune = filters.get('commune') || undefined
  const locationType = filters.get('location_type') || undefined
  const q = filters.get('q') || undefined

  const analytics = useAsync(() => fetchBusinessAnalytics({ industry, commune, location_type: locationType }), [industry, commune, locationType])
  const geo = useAsync(() => fetchCompanyGeoJson(industry, commune), [industry, commune])
  const directory = useAsync(() => fetchCompanies({ industry, commune, q, location_type: locationType, page_size: DIRECTORY_LIMIT }), [industry, commune, q, locationType])
  const valueByCommune = useMemo(() => Object.fromEntries((analytics.data?.matrix ?? []).map((row) => [row.commune_code, row.total])), [analytics.data])

  const columns: Column<CompanyItem>[] = [
    { key: 'name', header: 'Tên', value: (row) => row.name },
    { key: 'industry', header: 'Ngành', value: (row) => INDUSTRY_LABELS[row.industry_code] },
    { key: 'commune', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'park', header: 'Khu công nghiệp', value: (row) => row.park_code },
    { key: 'type', header: 'Loại địa điểm', value: (row) => LOCATION_TYPE_LABELS[row.location_type] },
    { key: 'origin', header: 'Nguồn nhập', value: (row) => ORIGIN_LABELS[row.origin] },
    {
      key: 'map',
      header: 'Bản đồ',
      value: () => null,
      render: (row) => (
        <button type="button" onClick={() => navigate(`/map?company=${row.id}`)} className="text-brand-600 hover:underline">
          Xem chi tiết
        </button>
      ),
    },
  ]

  if (analytics.loading && !analytics.data) return <StatusPanel>Đang tải doanh nghiệp...</StatusPanel>
  const data = analytics.data
  const industryData = (data?.industries ?? []).map((item) => ({ id: item.code, label: INDUSTRY_LABELS[item.code] ?? item.code, value: item.count, color: INDUSTRY_COLORS[item.code] }))

  return (
    <div>
      <PageHeader title="Doanh nghiệp" subtitle="Doanh nghiệp trong các khu công nghiệp và gắn thẻ trên OpenStreetMap" />
      <FilterBar onReset={filters.reset}>
        <FilterSelect label="Ngành" value={filters.get('industry')} options={INDUSTRIES.map((value) => ({ value, label: INDUSTRY_LABELS[value] }))} onChange={(value) => filters.set('industry', value)} />
        <FilterSelect label="Xã, phường" value={filters.get('commune')} options={communes.options} onChange={(value) => filters.set('commune', value)} />
        <FilterSelect label="Loại địa điểm" value={filters.get('location_type')} options={Object.entries(LOCATION_TYPE_LABELS).map(([value, label]) => ({ value, label }))} onChange={(value) => filters.set('location_type', value)} />
        <label className="flex min-w-44 flex-col gap-1 text-xs font-medium text-ink-600">
          Tìm theo tên
          <input type="search" value={filters.get('q')} onChange={(event) => filters.set('q', event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal text-ink-900" />
        </label>
      </FilterBar>
      {analytics.error || !data ? (
        <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: analytics.reload }}>
          Không tải được doanh nghiệp: {analytics.error ?? 'không có dữ liệu'}
        </StatusPanel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Tổng doanh nghiệp" value={formatInteger(data.total)} />
            <KpiCard label="Xã, phường có doanh nghiệp" value={formatInteger(data.communes_covered)} detail="trên tổng số 95 xã, phường" />
            <KpiCard label="Ngành nhiều nhất" value={data.industries[0] ? INDUSTRY_LABELS[data.industries[0].code] : '—'} detail={data.industries[0] ? `${formatInteger(data.industries[0].count)} doanh nghiệp` : undefined} />
          </div>
          {data.total === 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Không có doanh nghiệp nào khớp bộ lọc.</p>}
          <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
            Danh sách chính thức không có địa chỉ và mã số thuế. Phần lớn doanh nghiệp đặt tại khu công nghiệp, nên bản đồ chỉ thể hiện khu vực, không phải vị trí nhà máy.
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <ChartFrame title="Doanh nghiệp theo ngành" subtitle="Bấm một ngành để lọc" columns={['Ngành', 'Số doanh nghiệp']} rows={industryData.map((item) => [item.label, formatInteger(item.value)])}>
              <BarList ariaLabel="Số doanh nghiệp theo ngành" data={industryData} onSelect={(datum) => filters.set('industry', datum.id ?? '')} />
            </ChartFrame>
            <ChartFrame title="Mười xã, phường nhiều doanh nghiệp nhất" columns={['Xã, phường', 'Số doanh nghiệp']} rows={data.top_by_count.map((row) => [row.commune_name, formatInteger(row.value)])}>
              <BarList ariaLabel="Mười xã, phường nhiều doanh nghiệp nhất" color="#0f766e" data={data.top_by_count.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.value }))} onSelect={(datum) => filters.set('commune', datum.id ?? '')} />
            </ChartFrame>
            <ChartFrame title="Mười xã, phường mật độ doanh nghiệp cao nhất" columns={['Xã, phường', 'Doanh nghiệp/km²']} rows={data.top_by_density.map((row) => [row.commune_name, formatDecimal(row.value)])}>
              <BarList ariaLabel="Mười xã, phường mật độ doanh nghiệp cao nhất" color="#7c3aed" data={data.top_by_density.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.value }))} unit="doanh nghiệp/km²" />
            </ChartFrame>
            <section aria-label="Bản đồ doanh nghiệp" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-900">Bản đồ doanh nghiệp</h2>
                <div role="radiogroup" aria-label="Kiểu hiển thị" className="flex gap-1 text-xs">
                  {(
                    [
                      ['cluster', 'Cụm'],
                      ['heat', 'Mật độ nhiệt'],
                    ] as const
                  ).map(([key, label]) => (
                    <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)} className={`rounded-md px-2.5 py-1 font-medium ${mode === key ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <CommuneValueMap values={valueByCommune} legendTitle="Số doanh nghiệp" ramp="teal" compact height="h-80" selected={commune ?? null} onSelect={(code) => filters.set('commune', code)}>
                {geo.data && mode === 'cluster' && <ClusterLayer<CompanyProperties> layerId="companies" data={geo.data} colorBy={COLOR} clusterColor="#0f766e" onSelect={(item) => navigate(`/map?company=${item.id}`)} />}
                {geo.data && mode === 'heat' && <HeatLayer layerId="companies" data={geo.data} />}
              </CommuneValueMap>
            </section>
          </div>
          <div className="mt-4">
            <MatrixTable title="Doanh nghiệp theo xã, phường" rows={data.matrix} codes={data.industries.map((item) => item.code)} labels={INDUSTRY_LABELS} totalHeader="Tổng" fileName="doanh-nghiep-theo-xa.csv" />
          </div>
          <BusinessDeepDive data={data} onSelectIndustry={(code) => filters.set('industry', code)} onSelectCommune={(code) => filters.set('commune', code)} />
          <div className="mt-4">
            {directory.loading && !directory.data ? (
              <StatusPanel compact>Đang tải danh sách...</StatusPanel>
            ) : directory.error || !directory.data ? (
              <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: directory.reload }}>
                Không tải được danh sách: {directory.error}
              </StatusPanel>
            ) : (
              <>
                <DataTable title="Danh sách doanh nghiệp" columns={columns} rows={directory.data.items} rowKey={(row) => String(row.id)} fileName="doanh-nghiep.csv" searchable={false} />
                {directory.data.total > DIRECTORY_LIMIT && <p className="mt-1 text-xs text-ink-500">Hiển thị {DIRECTORY_LIMIT} trong {formatInteger(directory.data.total)} doanh nghiệp. Thu hẹp bộ lọc để xem đủ.</p>}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
