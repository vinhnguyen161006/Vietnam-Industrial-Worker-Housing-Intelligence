import { useAsync } from '../../hooks/useAsync'
import { fetchGapValidation } from '../../services/platformService'
import type { TopShares } from '../../types/platform'
import { formatInteger, formatPercent } from '../../utils/format'
import { validationSummary } from '../../utils/gapText'
import ChartFrame from '../charts/ChartFrame'
import GroupedBars from '../charts/GroupedBars'
import StatusPanel from '../common/StatusPanel'

const BASELINES: { key: keyof TopShares; label: string; color: string }[] = [
  { key: 'model', label: 'Mô hình khoảng trống', color: '#0d9488' },
  { key: 'no_competition', label: 'Bỏ điểm trừ cạnh tranh', color: '#7dd3c0' },
  { key: 'density', label: 'Chỉ mật độ dân số', color: '#1d3a63' },
  { key: 'population', label: 'Chỉ tổng dân số', color: '#ea580c' },
  { key: 'random', label: 'Chọn ngẫu nhiên', color: '#94a3b8' },
]

export default function GapValidationPanel() {
  const validation = useAsync(fetchGapValidation, [])
  if (validation.loading) return <StatusPanel compact>Đang kiểm chứng mô hình...</StatusPanel>
  if (validation.error || !validation.data) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: validation.reload }}>
        Không tải được kết quả kiểm chứng: {validation.error}
      </StatusPanel>
    )
  }
  const { chains } = validation.data
  return (
    <div className="flex flex-col gap-2">
      <ChartFrame
        title="Mô hình khớp thực tế đến đâu?"
        subtitle="Tỷ lệ cửa hàng của chuỗi nằm trong 20 xã, phường đứng đầu (%)"
        columns={['Chuỗi', 'Cửa hàng', 'Xã, phường có mặt', ...BASELINES.flatMap((item) => [`${item.label}, top 10`, `${item.label}, top 20`])]}
        rows={chains.map((chain) => [chain.label, formatInteger(chain.stores), formatInteger(chain.communes), ...BASELINES.flatMap((item) => [formatPercent(chain.top10[item.key]), formatPercent(chain.top20[item.key])])])}
      >
        <GroupedBars
          ariaLabel="Tỷ lệ cửa hàng chuỗi trong 20 xã, phường đứng đầu theo từng cách xếp hạng"
          categories={chains.map((chain) => `${chain.label} (${formatInteger(chain.stores)})`)}
          series={BASELINES.map((item) => ({ name: item.label, color: item.color, values: chains.map((chain) => Math.round((chain.top20[item.key] ?? 0) * 1000) / 10) }))}
        />
      </ChartFrame>
      <p className="text-sm text-ink-700">{validationSummary(validation.data)}</p>
    </div>
  )
}
