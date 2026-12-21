import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import BarList from '../components/charts/BarList'
import ChartFrame from '../components/charts/ChartFrame'
import Donut from '../components/charts/Donut'
import StatusPanel from '../components/common/StatusPanel'
import PageHeader from '../components/common/PageHeader'
import KpiCard from '../components/dashboard/KpiCard'
import ClusterLayer from '../components/map/ClusterLayer'
import CommuneValueMap from '../components/map/CommuneValueMap'
import { useAsync } from '../hooks/useAsync'
import { useCommuneGeoJson } from '../hooks/useCommuneGeoJson'
import { fetchCompanyGeoJson, fetchPoiGeoJson } from '../services/marketService'
import { fetchOverview } from '../services/platformService'
import { INDUSTRIES, POI_GROUPS, type CompanyProperties, type PoiProperties } from '../types/market'
import { downloadCsv } from '../utils/csv'
import { insightText } from '../utils/insightText'
import { formatDecimal, formatInteger } from '../utils/format'
import { INDUSTRY_COLORS, INDUSTRY_LABELS, POI_GROUP_COLORS, POI_GROUP_LABELS } from '../utils/labels'

type Overlay = 'none' | 'pois' | 'companies'
type Ranking = 'population' | 'density'

const POI_COLOR: unknown[] = ['match', ['get', 'category'], ...POI_GROUPS.flatMap((group) => [group, POI_GROUP_COLORS[group]]), '#64748b']
const COMPANY_COLOR: unknown[] = ['match', ['get', 'industry_code'], ...INDUSTRIES.flatMap((code) => [code, INDUSTRY_COLORS[code]]), '#94a3b8']

export default function DashboardPage() {
  const navigate = useNavigate()
  const overview = useAsync(fetchOverview, [])
  const communes = useCommuneGeoJson()
  const [overlay, setOverlay] = useState<Overlay>('none')
  const [ranking, setRanking] = useState<Ranking>('population')
  const pois = useAsync(() => (overlay === 'pois' ? fetchPoiGeoJson() : Promise.resolve(null)), [overlay])
  const companies = useAsync(() => (overlay === 'companies' ? fetchCompanyGeoJson() : Promise.resolve(null)), [overlay])

  const values = useMemo(
    () => Object.fromEntries((communes.data?.features ?? []).map((feature) => [feature.properties.commune_code, feature.properties.population_density])),
    [communes.data],
  )

  if (overview.loading) return <StatusPanel>Đang tải tổng quan...</StatusPanel>
  if (overview.error || !overview.data) {
    return (
      <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: overview.reload }}>
        Không tải được tổng quan: {overview.error ?? 'không có dữ liệu'}
      </StatusPanel>
    )
  }
  const data = overview.data
  const top = ranking === 'population' ? data.top_population : data.top_density
  const poiData = data.poi_groups.map((item) => ({ id: item.code, label: POI_GROUP_LABELS[item.code] ?? item.code, value: item.count, color: POI_GROUP_COLORS[item.code] }))
  const industryData = data.industries.map((item) => ({ id: item.code, label: INDUSTRY_LABELS[item.code] ?? item.code, value: item.count, color: INDUSTRY_COLORS[item.code] }))

  return (
    <div>
      <PageHeader
        title="Tổng quan thị trường Đồng Nai"
        subtitle={`Dân số ước tính năm ${data.kpis.population_year ?? '—'} · ranh giới hành chính 2025`}
        actions={
          <>
            <Link to="/map" className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700">
              Mở bản đồ
            </Link>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'tong-quan-top-10.csv',
                  ['Xã, phường', 'Dân số ước tính', 'Mật độ ước tính'],
                  data.top_population.map((item) => [item.commune_name, item.value, data.top_density.find((entry) => entry.commune_code === item.commune_code)?.value ?? '']),
                )
              }
              className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
            >
              Xuất CSV
            </button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Dân số" value={data.kpis.population === null ? '—' : `≈${formatInteger(data.kpis.population)}`} detail={`Năm ${data.kpis.population_year ?? '—'}`} to="/analytics/population" />
        <KpiCard label="Xã, phường" value={formatInteger(data.kpis.communes)} detail={`${formatInteger(data.kpis.area_km2)} km²`} to="/analytics/population" />
        <KpiCard label="Điểm quan tâm" value={formatInteger(data.kpis.pois)} detail="10 nhóm" to="/analytics/poi" />
        <KpiCard label="Doanh nghiệp" value={formatInteger(data.kpis.companies)} detail="Danh sách chính thức và OSM" to="/analytics/business" />
        <KpiCard label="Chiều dài đường" value={`${formatInteger(data.kpis.road_km)} km`} detail="5 cấp đường" to="/map?layers=roads" />
        <KpiCard label="Mật độ trung bình" value={data.kpis.population === null ? '—' : `≈${formatDecimal(data.kpis.population / data.kpis.area_km2)}`} detail="người/km²" to="/spatial-analysis" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section aria-label="Bản đồ thu nhỏ" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-900">Mật độ dân số theo xã, phường</h2>
            <div role="radiogroup" aria-label="Lớp phủ bản đồ" className="flex gap-1 text-xs">
              {(
                [
                  ['none', 'Không'],
                  ['pois', 'Điểm quan tâm'],
                  ['companies', 'Doanh nghiệp'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={overlay === key}
                  onClick={() => setOverlay(key)}
                  className={`rounded-md px-2.5 py-1 font-medium ${overlay === key ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <CommuneValueMap values={values} legendTitle="Mật độ (người/km²)" compact height="h-80" onSelect={(code) => navigate(`/map?commune=${code}`)}>
            {overlay === 'pois' && pois.data && <ClusterLayer<PoiProperties> layerId="pois" data={pois.data} colorBy={POI_COLOR} clusterColor="#1d4ed8" onSelect={(item) => navigate(`/map?poi=${item.id}`)} />}
            {overlay === 'companies' && companies.data && (
              <ClusterLayer<CompanyProperties> layerId="companies" data={companies.data} colorBy={COMPANY_COLOR} clusterColor="#0f766e" onSelect={(item) => navigate(`/map?company=${item.id}`)} />
            )}
          </CommuneValueMap>
          <Link to="/map" className="self-start text-sm font-medium text-brand-600 hover:underline">
            Mở bản đồ đầy đủ
          </Link>
        </section>

        <ChartFrame
          title="Mười xã, phường dẫn đầu"
          columns={['Xã, phường', ranking === 'population' ? 'Dân số' : 'Mật độ']}
          rows={top.map((item) => [item.commune_name, formatInteger(item.value)])}
        >
          <div className="flex flex-col gap-2">
            <div role="radiogroup" aria-label="Chỉ số xếp hạng" className="flex gap-1 text-xs">
              {(
                [
                  ['population', 'Dân số'],
                  ['density', 'Mật độ'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={ranking === key}
                  onClick={() => setRanking(key)}
                  className={`rounded-md px-2.5 py-1 font-medium ${ranking === key ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <BarList
              ariaLabel={`Mười xã, phường có ${ranking === 'population' ? 'dân số' : 'mật độ'} cao nhất`}
              data={top.map((item) => ({ id: item.commune_code, label: item.commune_name, value: item.value }))}
              unit={ranking === 'population' ? 'người' : 'người/km²'}
              onSelect={(datum) => navigate(`/map?commune=${datum.id}`)}
            />
          </div>
        </ChartFrame>

        <ChartFrame title="Cơ cấu điểm quan tâm" columns={['Nhóm', 'Số điểm']} rows={poiData.map((item) => [item.label, formatInteger(item.value)])}>
          <Donut ariaLabel="Cơ cấu điểm quan tâm theo nhóm" data={poiData} onSelect={(datum) => navigate(`/analytics/poi?group=${datum.id}`)} />
        </ChartFrame>

        <ChartFrame title="Cơ cấu doanh nghiệp theo ngành" columns={['Ngành', 'Số doanh nghiệp']} rows={industryData.map((item) => [item.label, formatInteger(item.value)])}>
          <Donut ariaLabel="Cơ cấu doanh nghiệp theo ngành" data={industryData} onSelect={(datum) => navigate(`/analytics/business?industry=${datum.id}`)} />
        </ChartFrame>
      </div>

      <section aria-label="Điểm nổi bật" className="mt-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <h2 className="mb-2 text-base font-semibold text-ink-900">Điểm nổi bật</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {data.insights.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-3 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-800">
              <span>{insightText(item)}</span>
              <Link to={item.link} className="shrink-0 text-xs font-medium text-brand-600 hover:underline">
                Xem chi tiết
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
