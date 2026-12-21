import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'

import BarList from '../components/charts/BarList'
import ChartFrame from '../components/charts/ChartFrame'
import Donut from '../components/charts/Donut'
import FilterBar, { FilterSelect } from '../components/common/FilterBar'
import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import ClusterLayer from '../components/map/ClusterLayer'
import CommuneValueMap from '../components/map/CommuneValueMap'
import DataTable, { type Column } from '../components/tables/DataTable'
import MatrixTable from '../components/tables/MatrixTable'
import { useAsync } from '../hooks/useAsync'
import { useCommuneOptions } from '../hooks/useCommuneOptions'
import { useUrlFilters } from '../hooks/useUrlFilters'
import { fetchPoiGeoJson, fetchPois } from '../services/marketService'
import { fetchPoiAnalytics } from '../services/platformService'
import { POI_GROUPS, type PoiGroup, type PoiItem, type PoiProperties } from '../types/market'
import { formatDecimal, formatInteger } from '../utils/format'
import { POI_GROUP_COLORS, POI_GROUP_LABELS } from '../utils/labels'

const KEYS = ['group', 'commune', 'source', 'q'] as const
const COLOR: unknown[] = ['match', ['get', 'category'], ...POI_GROUPS.flatMap((group) => [group, POI_GROUP_COLORS[group]]), '#64748b']
const DIRECTORY_LIMIT = 500

export default function PoiPage() {
  const navigate = useNavigate()
  const filters = useUrlFilters(KEYS)
  const communes = useCommuneOptions()
  const group = (filters.get('group') || undefined) as PoiGroup | undefined
  const commune = filters.get('commune') || undefined
  const source = filters.get('source') ? Number(filters.get('source')) : undefined
  const q = filters.get('q') || undefined

  const analytics = useAsync(() => fetchPoiAnalytics({ group, commune, source }), [group, commune, source])
  const geo = useAsync(() => fetchPoiGeoJson(group, commune), [group, commune])
  const directory = useAsync(() => fetchPois({ category: group, commune, q, source, page_size: DIRECTORY_LIMIT }), [group, commune, q, source])

  const valueByCommune = useMemo(() => Object.fromEntries((analytics.data?.matrix ?? []).map((row) => [row.commune_code, row.total])), [analytics.data])
  const columns: Column<PoiItem>[] = [
    { key: 'name', header: 'Tên', value: (row) => row.name ?? 'Chưa có tên' },
    { key: 'group', header: 'Nhóm', value: (row) => POI_GROUP_LABELS[row.category] },
    { key: 'subtype', header: 'Loại', value: (row) => row.subtype.replace(/_/g, ' ') },
    { key: 'commune', header: 'Xã, phường', value: (row) => row.commune_name },
    {
      key: 'map',
      header: 'Bản đồ',
      value: () => null,
      render: (row) => (
        <button type="button" onClick={() => navigate(`/map?poi=${row.id}`)} className="text-brand-600 hover:underline">
          Xem trên bản đồ
        </button>
      ),
    },
  ]

  if (analytics.loading && !analytics.data) return <StatusPanel>Đang tải điểm quan tâm...</StatusPanel>
  const data = analytics.data
  const groupData = (data?.groups ?? []).map((item) => ({ id: item.code, label: POI_GROUP_LABELS[item.code] ?? item.code, value: item.count, color: POI_GROUP_COLORS[item.code] }))
  const densest = data ? [...data.matrix].sort((a, b) => b.per_km2 - a.per_km2)[0] : undefined

  return (
    <div>
      <PageHeader title="Điểm quan tâm" subtitle="Dịch vụ, tiện ích và hạ tầng quanh các xã, phường Đồng Nai" />
      <FilterBar onReset={filters.reset}>
        <FilterSelect label="Nhóm" value={filters.get('group')} options={POI_GROUPS.map((value) => ({ value, label: POI_GROUP_LABELS[value] }))} onChange={(value) => filters.set('group', value)} />
        <FilterSelect label="Xã, phường" value={filters.get('commune')} options={communes.options} onChange={(value) => filters.set('commune', value)} />
        <FilterSelect label="Nguồn" value={filters.get('source')} options={(data?.sources ?? []).map((item) => ({ value: String(item.source_id), label: item.source_name }))} onChange={(value) => filters.set('source', value)} />
        <label className="flex min-w-44 flex-col gap-1 text-xs font-medium text-ink-600">
          Tìm theo tên
          <input type="search" value={filters.get('q')} onChange={(event) => filters.set('q', event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal text-ink-900" />
        </label>
      </FilterBar>
      {analytics.error || !data ? (
        <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: analytics.reload }}>
          Không tải được điểm quan tâm: {analytics.error ?? 'không có dữ liệu'}
        </StatusPanel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard label="Tổng điểm quan tâm" value={formatInteger(data.total)} />
            <KpiCard label="Số nhóm có dữ liệu" value={formatInteger(data.groups.length)} detail={`trên ${POI_GROUPS.length} nhóm`} />
            <KpiCard label="Dày đặc nhất" value={densest?.commune_name ?? '—'} detail={densest ? `${formatDecimal(densest.per_km2)} điểm/km²` : undefined} />
            <KpiCard label="Nguồn dữ liệu" value={formatInteger(data.sources.length)} />
          </div>
          {data.total === 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Không có điểm quan tâm nào khớp bộ lọc.</p>}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <ChartFrame title="Cơ cấu theo nhóm" subtitle="Bấm một nhóm để lọc" columns={['Nhóm', 'Số điểm']} rows={groupData.map((item) => [item.label, formatInteger(item.value)])}>
              <Donut ariaLabel="Cơ cấu điểm quan tâm theo nhóm" data={groupData} onSelect={(datum) => filters.set('group', datum.id ?? '')} />
            </ChartFrame>
            <ChartFrame title="Mười xã, phường nhiều điểm nhất" columns={['Xã, phường', 'Số điểm']} rows={data.matrix.slice(0, 10).map((row) => [row.commune_name, formatInteger(row.total)])}>
              <BarList ariaLabel="Mười xã, phường nhiều điểm quan tâm nhất" data={data.matrix.slice(0, 10).map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.total }))} onSelect={(datum) => filters.set('commune', datum.id ?? '')} />
            </ChartFrame>
          </div>
          <section aria-label="Bản đồ điểm quan tâm" className="mt-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="mb-2 text-base font-semibold text-ink-900">Bản đồ điểm quan tâm</h2>
            <CommuneValueMap values={valueByCommune} legendTitle="Số điểm" ramp="orange" height="h-[28rem]" selected={commune ?? null} onSelect={(code) => filters.set('commune', code)}>
              {geo.data && <ClusterLayer<PoiProperties> layerId="pois" data={geo.data} colorBy={COLOR} clusterColor="#1d4ed8" onSelect={(item) => navigate(`/map?poi=${item.id}`)} />}
            </CommuneValueMap>
          </section>
          <div className="mt-4">
            <MatrixTable title="Điểm quan tâm theo xã, phường" rows={data.matrix} codes={data.groups.map((item) => item.code)} labels={POI_GROUP_LABELS} totalHeader="Tổng" fileName="diem-quan-tam-theo-xa.csv" />
          </div>
          <div className="mt-4">
            {directory.loading && !directory.data ? (
              <StatusPanel compact>Đang tải danh sách...</StatusPanel>
            ) : directory.error || !directory.data ? (
              <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: directory.reload }}>
                Không tải được danh sách: {directory.error}
              </StatusPanel>
            ) : (
              <>
                <DataTable title="Danh sách điểm quan tâm" columns={columns} rows={directory.data.items} rowKey={(row) => String(row.id)} fileName="diem-quan-tam.csv" searchable={false} />
                {directory.data.total > DIRECTORY_LIMIT && <p className="mt-1 text-xs text-ink-500">Hiển thị {DIRECTORY_LIMIT} trong {formatInteger(directory.data.total)} điểm. Thu hẹp bộ lọc để xem đủ.</p>}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
