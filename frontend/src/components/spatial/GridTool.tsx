import { useCallback, useMemo, useState } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { fetchGrid } from '../../services/platformService'
import type { GridCell } from '../../types/platform'
import { classIndex, quantileBreaks } from '../../utils/classify'
import { formatDecimal, formatInteger } from '../../utils/format'
import { formatSite } from '../../utils/sites'
import { Segmented } from '../common/ViewSwitcher'
import StatusPanel from '../common/StatusPanel'
import { CHOROPLETH_CLASSES, classColor, NO_DATA_COLOR } from '../map/choropleth'
import ChoroplethLegend from '../map/ChoroplethLegend'
import FitBounds from '../map/FitBounds'
import GridLayer from '../map/GridLayer'
import ToolShell, { mapPadding, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import { TargetGroupSelect } from './controls'

const PILOT = '26041'
const METRICS = [
  { key: 'population', label: 'Dân số' },
  { key: 'score', label: 'Điểm khoảng trống' },
] as const
const SELECT_CLASS = 'rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900'
type Metric = (typeof METRICS)[number]['key']

export default function GridTool({ onTool }: MapToolProps) {
  const padding = useMemo(mapPadding, [])
  const [group, setGroup] = useState('grocery')
  const [metric, setMetric] = useState<Metric>('population')
  const [selected, setSelected] = useState<number | null>(null)
  const grid = useAsync(() => fetchGrid(PILOT, group), [group])
  const cells = grid.data?.cells

  const read = useCallback((cell: GridCell) => (metric === 'score' ? cell.score : cell.population > 0 ? cell.population : null), [metric])
  const breaks = useMemo(() => quantileBreaks((cells ?? []).flatMap((cell) => read(cell) ?? []), CHOROPLETH_CLASSES), [cells, read])
  const ramp = metric === 'score' ? 'teal' : 'blue'
  const colorOf = useCallback(
    (cell: GridCell) => {
      const value = read(cell)
      return value === null ? NO_DATA_COLOR : classColor(classIndex(value, breaks), breaks.length + 1, ramp)
    },
    [read, breaks, ramp],
  )
  const shapes = useMemo(() => (cells ?? []).map((cell) => cell.polygon), [cells])
  const ranked = useMemo(() => (cells ?? []).filter((cell) => cell.rank !== null).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)), [cells])
  const [maxRivals, setMaxRivals] = useState('')
  const [maxSchool, setMaxSchool] = useState('')
  const passes = useCallback(
    (cell: GridCell) => (maxRivals === '' || cell.existing_500m <= Number(maxRivals)) && (maxSchool === '' || cell.school_m <= Number(maxSchool)),
    [maxRivals, maxSchool],
  )
  const matching = useMemo(() => ranked.filter(passes), [ranked, passes])
  const shownCells = useMemo(() => (cells ?? []).filter(passes), [cells, passes])
  const picked = cells?.find((cell) => cell.id === selected)

  const columns: Column<GridCell>[] = [
    { key: 'rank', header: 'Hạng', value: (row) => row.rank, align: 'right' },
    { key: 'score', header: 'Điểm', value: (row) => row.score, align: 'right', render: (row) => formatDecimal(row.score) },
    { key: 'population', header: 'Dân số (≈)', value: (row) => row.population, align: 'right', render: (row) => `≈${formatInteger(row.population)}` },
    { key: 'existing', header: 'Cùng loại trong 500 m', value: (row) => row.existing_500m, align: 'right' },
    { key: 'road', header: 'Tới đường lớn (≈ m)', value: (row) => row.road_m, align: 'right', render: (row) => formatInteger(row.road_m) },
    { key: 'school', header: 'Tới điểm giáo dục (≈ m)', value: (row) => row.school_m, align: 'right', render: (row) => formatInteger(row.school_m) },
    { key: 'pois', header: 'Điểm quan tâm trong ô', value: (row) => row.poi_total, align: 'right' },
    { key: 'centre', header: 'Tâm ô', value: (row) => formatSite(row.centre) },
    {
      key: 'use',
      header: 'Vị trí',
      value: () => null,
      render: (row) => (
        <button type="button" onClick={() => onTool('sites', row.centre)} aria-label={`Dùng ô hạng ${row.rank} làm vị trí A`} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
          Dùng làm vị trí A
        </button>
      ),
    },
  ]

  return (
    <>
      {cells && <GridLayer cells={shownCells} colorOf={colorOf} selected={selected} onSelect={setSelected} />}
      <FitBounds shapes={shapes} padding={padding} />
      <ToolShell
        title="Lưới 250 m"
        onClose={() => onTool(null)}
        onReset={() => {
          setGroup('grocery')
          setMetric('population')
          setMaxRivals('')
          setMaxSchool('')
          setSelected(null)
        }}
        drawer={cells && <DataTable title="Các ô đứng đầu" columns={columns} rows={matching} rowKey={(row) => String(row.id)} fileName="luoi-250m.csv" searchable={false} />}
      >
        {grid.error && (
          <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: grid.reload }}>
            Không tải được lưới: {grid.error}
          </StatusPanel>
        )}
        {grid.loading && <p className="text-ink-500">Đang tính...</p>}
        {grid.data && cells && (
          <>
            <p className="font-semibold text-ink-900">Thí điểm: {grid.data.commune_name}</p>
        <Segmented options={METRICS} value={metric} onChange={setMetric} label="Tô màu theo" />
        <TargetGroupSelect value={group} onChange={setGroup} />
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
          Cùng loại trong 500 m
          <select value={maxRivals} onChange={(event) => setMaxRivals(event.target.value)} className={SELECT_CLASS}>
            <option value="">Tất cả</option>
            {[0, 3, 5, 10].map((value) => (
              <option key={value} value={value}>
                {value === 0 ? 'Chưa có' : `Tối đa ${value}`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
          Cách điểm giáo dục
          <select value={maxSchool} onChange={(event) => setMaxSchool(event.target.value)} className={SELECT_CLASS}>
            <option value="">Tất cả</option>
            {[200, 500, 1000].map((value) => (
              <option key={value} value={value}>
                Dưới {formatInteger(value)} m
              </option>
            ))}
          </select>
        </label>
        <span role="status" className="text-sm text-ink-600">
          {formatInteger(shownCells.length)}/{formatInteger(cells.length)} ô
        </span>
            <ChoroplethLegend title={metric === 'score' ? 'Điểm khoảng trống' : 'Dân số mỗi ô (≈)'} breaks={breaks} hasNoData ramp={ramp} format={metric === 'score' ? formatDecimal : formatInteger} />
            {picked && (
              <div role="status" className="flex flex-col items-start gap-1 rounded-lg bg-ink-50 px-3 py-2">
                <span className="font-medium text-ink-900">{picked.rank === null ? 'Ô dưới 10 dân, không xếp hạng' : `Ô hạng ${picked.rank}, ${formatDecimal(picked.score)} điểm`}</span>
                <span>≈{formatInteger(picked.population)} người</span>
                <span>{formatInteger(picked.existing_500m)} điểm cùng loại trong 500 m</span>
                <button type="button" onClick={() => onTool('sites', picked.centre)} className="text-xs font-medium text-brand-600 hover:underline">
                  Dùng ô này làm vị trí A
                </button>
              </div>
            )}
          </>
        )}
      </ToolShell>
    </>
  )
}
