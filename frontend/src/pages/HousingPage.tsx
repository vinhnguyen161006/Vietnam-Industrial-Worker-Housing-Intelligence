import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import ChartFrame from '../components/charts/ChartFrame'
import { CriteriaContribution, GapLollipop, ParkSupplyGapChart, ScoreHistogram, scoreBinLabels, type ParkBar } from '../components/charts/HousingCharts'
import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import TopCommunesTable from '../components/tables/TopCommunesTable'
import { useAsync } from '../hooks/useAsync'
import { DEFAULT_DEMAND_PARAMS, fetchDemand, fetchHousingProjects, fetchRentalPrices } from '../services/parkService'
import { fetchScores } from '../services/scoringService'
import { FOCUS_NAME, FOCUS_PROVINCE } from '../utils/focus'
import { formatDate, formatDecimal, formatInteger } from '../utils/format'
import { CRITERION_ORDER, CRITERION_SHORT, HOUSING_STATUS_LABELS } from '../utils/labels'

const TOP_COMMUNES = 10
const TABLE_ROWS = 15
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const approx = (value: number) => `≈${formatInteger(value)}`
const percent = (part: number, whole: number) => (whole > 0 ? `${formatDecimal(Math.round((part / whole) * 1000) / 10)}%` : '0%')
const money = (value: number) => `${formatInteger(value)} đ`

function Pending({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <p className="text-sm text-danger-600">Không tải được phần này: {error}</p>
  if (loading) return <p className="text-sm text-ink-500">Đang tải...</p>
  return <>{children}</>
}

export default function HousingPage() {
  const demand = useAsync(() => fetchDemand(DEFAULT_DEMAND_PARAMS), [])
  const scores = useAsync(() => fetchScores({ top_n: 400 }), [])
  const projects = useAsync(() => fetchHousingProjects(FOCUS_PROVINCE), [])
  const rents = useAsync(() => fetchRentalPrices(FOCUS_PROVINCE), [])

  const demandData = demand.data
  const scoreItems = useMemo(() => scores.data?.items ?? [], [scores.data])
  const projectItems = useMemo(() => projects.data?.items ?? [], [projects.data])
  const rentItems = useMemo(() => rents.data?.items ?? [], [rents.data])

  const parkBars = useMemo<ParkBar[]>(
    () =>
      [...(demandData?.parks ?? [])]
        .sort((a, b) => b.demand - a.demand)
        .slice(0, 12)
        .map((item) => ({ name: item.name, met: Math.min(item.supply, item.demand), gap: item.gap })),
    [demandData],
  )
  const topGap = useMemo(
    () =>
      [...(demandData?.communes ?? [])]
        .sort((a, b) => b.allocated_gap - a.allocated_gap)
        .slice(0, TOP_COMMUNES)
        .filter((item) => item.allocated_gap > 0)
        .map((item) => ({ name: item.commune_name, value: Math.round(item.allocated_gap) })),
    [demandData],
  )
  const topScored = scoreItems.slice(0, TOP_COMMUNES)
  const scoreCounts = scores.data?.histogram ?? []
  const meanScore = scoreItems.length ? sum(scoreItems.map((item) => item.score)) / scoreItems.length : 0
  const totalUnits = sum(projectItems.map((item) => item.units))

  const insights = useMemo(() => {
    const lines: string[] = []
    if (demandData && demandData.status !== 'ok') lines.push(demandData.message ?? 'Chưa đủ dữ liệu để tính nhu cầu chỗ ở.')
    const topPark = [...(demandData?.parks ?? [])].sort((a, b) => b.gap - a.gap)[0]
    if (topPark && topPark.gap > 0) lines.push(`Khu công nghiệp thiếu chỗ ở nhiều nhất: ${topPark.name} (${approx(topPark.gap)} người).`)
    if (topGap[0]) lines.push(`Xã, phường thiếu chỗ ở nhiều nhất: ${topGap[0].name} (${approx(topGap[0].value)} người).`)
    if (demandData && demandData.total_demand > 0) lines.push(`Chỗ ở hiện có đáp ứng khoảng ${percent(demandData.total_supply, demandData.total_demand)} nhu cầu thuê.`)
    if (scoreItems[0]) lines.push(`Xã, phường điểm cao nhất: ${scoreItems[0].commune_name} (${Math.round(scoreItems[0].score)} điểm).`)
    return lines
  }, [demandData, topGap, scoreItems])

  if (demand.loading && !demand.data) return <StatusPanel compact>Đang tải dữ liệu...</StatusPanel>
  if (demand.error) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: () => [demand, scores, projects, rents].forEach((request) => request.reload()) }}>
        Không tải được dữ liệu nhà ở công nhân: {demand.error}
      </StatusPanel>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`Nhà ở công nhân · ${FOCUS_NAME}`}
        subtitle="Phần mở rộng: nhu cầu chỗ thuê của công nhân khu công nghiệp. Số có dấu ≈ là ước tính, dựa trên các giả định mức D."
        actions={
          <Link to="/extension/scoring" className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-500">
            Chấm điểm vị trí
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Lao động KCN" value={demandData?.workers_total ? approx(demandData.workers_total) : '—'} detail={demandData?.workers_level ? `Mức ${demandData.workers_level}, cận dưới` : undefined} />
        <KpiCard label="Cần chỗ thuê" value={demandData ? approx(demandData.total_demand) : '—'} detail="người" />
        <KpiCard label="Đã có chỗ ở" value={demandData ? approx(demandData.total_supply) : '—'} detail={demandData ? `Đáp ứng ${percent(demandData.total_supply, demandData.total_demand)}` : undefined} />
        <KpiCard label="Còn thiếu" value={demandData ? approx(demandData.total_gap) : '—'} detail="người cần thuê chưa có chỗ" />
        <KpiCard label="Dự án nhà ở xã hội" value={formatInteger(projectItems.length)} detail={`${formatInteger(totalUnits)} căn`} />
        <KpiCard label="Điểm xã trung bình" value={formatDecimal(Math.round(meanScore * 10) / 10)} detail={scoreItems[0] ? `Cao nhất ${Math.round(scoreItems[0].score)}` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Điểm nổi bật" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-4">
          <h2 className="text-base font-semibold text-ink-900">Điểm nổi bật</h2>
          {insights.length > 0 ? (
            <ul className="flex flex-col gap-2.5 text-sm text-ink-700">
              {insights.map((line) => (
                <li key={line} className="border-l-2 border-brand-500 pl-3">
                  {line}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">Chưa có số liệu để tổng hợp.</p>
          )}
        </section>
        <ChartFrame
          className="lg:col-span-8"
          title="Chỗ ở cho công nhân theo khu công nghiệp"
          subtitle="12 khu công nghiệp có nhu cầu lớn nhất. Số ước tính."
          columns={['Khu công nghiệp', 'Đã có chỗ ở', 'Còn thiếu']}
          rows={parkBars.map((item) => [item.name, approx(item.met), approx(item.gap)])}
        >
          {parkBars.length > 0 ? <ParkSupplyGapChart items={parkBars} /> : <p className="text-sm text-ink-600">Chưa có khu công nghiệp nào trong dữ liệu.</p>}
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Xã, phường thiếu chỗ ở nhiều nhất"
          subtitle="Người cần thuê nhà, phân bổ theo khoảng cách tới khu công nghiệp. Số ước tính."
          columns={['Xã, phường', 'Thiếu (người)']}
          rows={topGap.map((item) => [item.name, approx(item.value)])}
        >
          {topGap.length > 0 ? <GapLollipop items={topGap} /> : <p className="text-sm text-ink-600">Không có xã nào thiếu chỗ ở.</p>}
        </ChartFrame>
        <ChartFrame
          title="Vì sao các xã dẫn đầu có điểm cao"
          subtitle="10 xã, phường điểm cao nhất; mỗi đoạn là phần điểm của một tiêu chí."
          columns={['Xã, phường', 'Hạng', 'Điểm', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={topScored.map((item) => [
            item.commune_name,
            item.rank,
            formatDecimal(Math.round(item.score * 10) / 10),
            ...CRITERION_ORDER.map((key) => formatDecimal(Math.round((item.criteria.find((entry) => entry.criterion === key)?.contribution ?? 0) * 10) / 10)),
          ])}
        >
          <Pending loading={scores.loading && !scores.data} error={scores.error}>
            <CriteriaContribution items={topScored} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Xã, phường điểm cao nhất" className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Xã, phường điểm cao nhất</h2>
            <p className="text-xs text-ink-500">Nhấn tên để mở trên bản đồ.</p>
          </div>
          <Pending loading={scores.loading && !scores.data} error={scores.error}>
            <TopCommunesTable items={scoreItems.slice(0, TABLE_ROWS)} />
          </Pending>
        </section>
        <ChartFrame
          className="lg:col-span-5"
          title="Phân bố điểm"
          subtitle="Số xã, phường theo khoảng điểm."
          columns={['Khoảng điểm', 'Số xã']}
          rows={scoreBinLabels(scoreCounts.length).map((label, index) => [label, scoreCounts[index]])}
        >
          <Pending loading={scores.loading} error={scores.error}>
            <ScoreHistogram counts={scoreCounts} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Dự án nhà ở xã hội" className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-7">
          <h2 className="text-base font-semibold text-ink-900">Dự án nhà ở xã hội</h2>
          <Pending loading={projects.loading} error={projects.error}>
            {projectItems.length === 0 ? (
              <p className="text-sm text-ink-600">Chưa có dự án nhà ở nào trong dữ liệu.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="text-xs text-ink-500">
                    <tr>
                      <th scope="col" className="py-1.5 pr-3 font-medium">Dự án</th>
                      <th scope="col" className="py-1.5 pr-3 font-medium">Tình trạng</th>
                      <th scope="col" className="py-1.5 pr-3 text-right font-medium">Số căn</th>
                      <th scope="col" className="py-1.5 pr-3 font-medium">Nguồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectItems.map((item) => (
                      <tr key={item.project_code} className="border-t border-ink-100 align-top">
                        <td className="py-2 pr-3 font-medium text-ink-900">{item.name}</td>
                        <td className="py-2 pr-3 text-ink-700">{HOUSING_STATUS_LABELS[item.status] ?? item.status}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatInteger(item.units)}</td>
                        <td className="py-2 pr-3 text-xs">
                          <a href={item.source.source_url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                            {item.source.publisher}
                          </a>
                          <span className="block text-ink-500">Mức {item.confidence_level}, vị trí gần đúng</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Pending>
        </section>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <section aria-label="Giá thuê tham chiếu" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Giá thuê tham chiếu</h2>
            <Pending loading={rents.loading} error={rents.error}>
              {rentItems.length === 0 ? (
                <p className="text-sm text-ink-600">Chưa có khung giá thuê nào trong dữ liệu.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm text-ink-700">
                  {rentItems.map((item) => (
                    <li key={`${item.unit_type}-${item.effective_date}`} className="border-l-2 border-brand-500 pl-3">
                      Nhà ở xã hội 30 m²: {item.min_vnd === item.max_vnd ? money(item.min_vnd) : `${money(item.min_vnd)} đến ${money(item.max_vnd)}`} mỗi tháng
                      <span className="block text-xs text-ink-500">
                        Hiệu lực {formatDate(item.effective_date)} · mức {item.confidence_level} ·{' '}
                        <a href={item.source.source_url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                          {item.source.publisher}
                        </a>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Pending>
          </section>
          <section aria-label="Giả định của mô hình" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Giả định của mô hình</h2>
            <ul className="flex flex-col gap-1.5 text-sm text-ink-700">
              {(demandData?.assumptions ?? []).map((item) => (
                <li key={item.name} className="flex justify-between gap-3">
                  <span>{item.label}</span>
                  <span className="shrink-0 tabular-nums text-ink-900">
                    {formatDecimal(item.value)} <span className="text-xs text-ink-500">· mức {item.level}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-ink-500">Đổi các giả định tại trang Chấm điểm vị trí. Đây là kết quả sàng lọc sơ bộ, không phải thẩm định đầu tư.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
