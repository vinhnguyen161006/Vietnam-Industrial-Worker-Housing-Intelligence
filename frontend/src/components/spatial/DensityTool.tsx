import { useEffect, useMemo, useState } from 'react'
import { ColumnChart } from '../charts/AnalyticsCharts'
import BarList from '../charts/BarList'
import ChartFrame from '../charts/ChartFrame'
import StatusPanel from '../common/StatusPanel'
import ToolShell, { type MapFill, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import { useAsync } from '../../hooks/useAsync'
import { runDensity } from '../../services/platformService'
import type { DensityResponse } from '../../types/platform'
import { INDUSTRIES, POI_GROUPS } from '../../types/market'
import { formatDecimal, formatInteger } from '../../utils/format'
import { equalBins } from '../../utils/stats'
import { INDUSTRY_LABELS, POI_GROUP_LABELS } from '../../utils/labels'
import { TRAVEL_PARAM, useSites } from '../../utils/sites'
import { Button, FillLegend, PickedCommune } from './controls'

const unitLabel: Record<DensityResponse['unit'], string> = { 'people/km2': 'người/km²', 'points/km2': 'điểm/km²', 'companies/km2': 'doanh nghiệp/km²' }

export default function DensityTool({ onTool, onFill }: MapToolProps) {
  const [metric, setMetric] = useState<'population' | 'poi' | 'business'>('population')
  const [group, setGroup] = useState('')
  const [industry, setIndustry] = useState('')
  const result = useAsync(
    () => runDensity(metric, metric === 'poi' && group ? group : undefined, metric === 'business' && industry ? industry : undefined),
    [metric, group, industry],
  )
  const { params, setParam } = useSites(TRAVEL_PARAM)
  const picked = params.get('commune')
  const fill = useMemo<MapFill | null>(
    () =>
      result.data && {
        values: Object.fromEntries(result.data.rows.map((row) => [row.commune_code, row.value])),
        title: `Mật độ (${unitLabel[result.data.unit]})`,
        ramp: 'orange',
        format: formatDecimal,
      },
    [result.data],
  )
  useEffect(() => {
    onFill(fill)
    return () => onFill(null)
  }, [fill, onFill])
  const pickedRow = result.data?.rows.find((row) => row.commune_code === picked)
  const columns: Column<DensityResponse['rows'][number]>[] = [
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'value', header: 'Mật độ', value: (row) => row.value, align: 'right', render: (row) => formatDecimal(row.value) },
    { key: 'count', header: metric === 'population' ? 'Dân số (≈)' : 'Số lượng', value: (row) => row.count, align: 'right', render: (row) => formatInteger(row.count) },
  ]
  const top = [...(result.data?.rows ?? [])].sort((a, b) => b.value - a.value).slice(0, 12)
  const drawer = result.data && (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
            <ChartFrame title="Mật độ cao nhất" subtitle={unitLabel[result.data.unit]} columns={['Xã, phường', 'Mật độ']} rows={top.map((row) => [row.commune_name, formatDecimal(row.value)])}>
              <BarList ariaLabel="Mười hai xã, phường mật độ cao nhất" color="#c2410c" unit={unitLabel[result.data.unit]} data={top.map((row) => ({ label: row.commune_name, value: Math.round(row.value * 100) / 100 }))} />
            </ChartFrame>
<ChartFrame title="Phân phối mật độ" subtitle={unitLabel[result.data.unit]} columns={['Khoảng', 'Số xã, phường']} rows={equalBins(result.data.rows.map((row) => row.value)).map((bin) => [`${formatDecimal(bin.from)}–${formatDecimal(bin.to)}`, bin.count])}>
            <ColumnChart ariaLabel="Phân phối mật độ theo xã, phường" color="#c2410c" labels={equalBins(result.data.rows.map((row) => row.value)).map((bin) => `${formatDecimal(bin.from)}–${formatDecimal(bin.to)}`)} values={equalBins(result.data.rows.map((row) => row.value)).map((bin) => bin.count)} />
          </ChartFrame>
      </div>
          <DataTable title="Mật độ theo xã, phường" columns={columns} rows={result.data.rows} rowKey={(row) => row.commune_code} fileName="mat-do-xa-phuong.csv" />
    </>
  )

  return (
    <ToolShell
      title="Mật độ"
      onClose={() => onTool(null)}
      onReset={() => {
        setMetric('population')
        setGroup('')
        setIndustry('')
        setParam('commune', null)
      }}
      drawer={drawer}
    >
        <div role="radiogroup" aria-label="Chỉ số mật độ" className="flex flex-wrap gap-2">
          {(
            [
              ['population', 'Dân số'],
              ['poi', 'Điểm quan tâm'],
              ['business', 'Doanh nghiệp'],
            ] as const
          ).map(([key, label]) => (
            <Button key={key} active={metric === key} onClick={() => setMetric(key)}>
              {label}
            </Button>
          ))}
        </div>
        {metric === 'poi' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            Nhóm
            <select value={group} onChange={(event) => setGroup(event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal">
              <option value="">Tất cả</option>
              {POI_GROUPS.map((code) => (
                <option key={code} value={code}>{POI_GROUP_LABELS[code]}</option>
              ))}
            </select>
          </label>
        )}
        {metric === 'business' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            Ngành
            <select value={industry} onChange={(event) => setIndustry(event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal">
              <option value="">Tất cả</option>
              {INDUSTRIES.map((code) => (
                <option key={code} value={code}>{INDUSTRY_LABELS[code]}</option>
              ))}
            </select>
          </label>
        )}
      {result.loading && <p className="text-ink-500">Đang tính mật độ...</p>}
      {result.error && (
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: result.reload }}>
          Không tính được mật độ: {result.error}
        </StatusPanel>
      )}
      {fill && <FillLegend fill={fill} />}
      {pickedRow && result.data ? (
        <PickedCommune name={pickedRow.commune_name} value={`${formatDecimal(pickedRow.value)} ${unitLabel[result.data.unit]}`} onOpen={() => onTool(null)} />
      ) : (
        <p className="text-xs text-ink-600">Bấm một xã, phường trên bản đồ để xem số liệu.</p>
      )}
    </ToolShell>
  )
}
