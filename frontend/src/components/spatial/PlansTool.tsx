import { useState } from 'react'
import { Link } from 'react-router-dom'

import { planQuery, readPlans, writePlans, type SavedPlan } from '../../utils/savedPlans'
import { mapToolLink, SITE_KEYS, SITE_LABELS, TRAVEL_PARAM, useSites } from '../../utils/sites'
import StatusPanel from '../common/StatusPanel'
import ToolShell, { type MapToolProps } from '../map/ToolShell'

const BUTTON = 'rounded-lg border border-ink-200 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50 disabled:opacity-50'

export default function PlansTool({ onTool }: MapToolProps) {
  const { sites, params } = useSites(TRAVEL_PARAM)
  const [plans, setPlans] = useState(readPlans)
  const [name, setName] = useState('')
  const [saved, setSaved] = useState(true)
  const chosen = SITE_KEYS.filter((key) => sites[key].point)

  function update(next: SavedPlan[]) {
    setPlans(next)
    setSaved(writePlans(next))
  }

  function add() {
    const title = name.trim() || `Phương án ${plans.length + 1}`
    update([{ id: `${Date.now()}`, name: title, query: planQuery(params), savedAt: new Date().toISOString() }, ...plans])
    setName('')
  }

  function rename(plan: SavedPlan) {
    const title = window.prompt('Tên mới', plan.name)?.trim()
    if (title) update(plans.map((item) => (item.id === plan.id ? { ...item, name: title.slice(0, 80) } : item)))
  }

  return (
    <ToolShell title="Phương án đã lưu" onClose={() => onTool(null)}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
        className="flex flex-col gap-2"
      >
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
          Tên phương án
          <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-normal text-ink-900" />
        </label>
        <button type="submit" disabled={chosen.length === 0} className="rounded-lg bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
          Lưu phương án hiện tại
        </button>
        <p className="w-full text-xs text-ink-600">
          {chosen.length === 0 ? 'Chọn vị trí ở mục “So sánh 2 vị trí” trước khi lưu.' : `Đang chọn: ${chosen.map((key) => `${SITE_LABELS[key]} (${sites[key].raw})`).join('; ')}.`}
        </p>
      </form>
      {!saved && (
        <p role="alert" className="text-xs text-red-600">
          Trình duyệt đang chặn lưu trữ: phương án sẽ mất khi đóng trang.
        </p>
      )}
      {plans.length === 0 ? (
        <StatusPanel compact>Chưa có phương án nào.</StatusPanel>
      ) : (
        <ul aria-label="Phương án đã lưu" className="flex flex-col">
          {plans.map((plan) => (
            <li key={plan.id} className="flex flex-wrap items-center gap-2 border-t border-ink-100 py-2">
              <div className="w-full">
                <p className="break-words text-sm font-semibold text-ink-900">{plan.name}</p>
                <p className="text-xs text-ink-500">{new Date(plan.savedAt).toLocaleString('vi-VN')}</p>
              </div>
              <Link to={mapToolLink('sites', new URLSearchParams(plan.query))} className={BUTTON}>Mở</Link>
              <Link to={`/report?${plan.query}`} className={BUTTON}>Báo cáo</Link>
              <button type="button" onClick={() => rename(plan)} className={BUTTON}>Đổi tên</button>
              <button type="button" aria-label={`Xóa ${plan.name}`} onClick={() => window.confirm(`Xóa phương án “${plan.name}”?`) && update(plans.filter((item) => item.id !== plan.id))} className={BUTTON}>Xóa</button>
            </li>
          ))}
        </ul>
      )}
    </ToolShell>
  )
}
