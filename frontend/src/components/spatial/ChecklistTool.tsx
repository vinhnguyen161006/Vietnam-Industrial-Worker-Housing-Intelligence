import { useState } from 'react'

import { CHECKLIST_TOTAL, readChecklist, SITE_CHECKLIST, writeChecklist, type ChecklistState } from '../../utils/siteChecklist'
import { SITE_KEYS, SITE_LABELS, TRAVEL_PARAM, useSites } from '../../utils/sites'
import ToolShell, { type MapToolProps } from '../map/ToolShell'
import { Button } from './controls'

function Checklist({ site }: { site: string }) {
  const [state, setState] = useState(() => readChecklist(site))
  const [saved, setSaved] = useState(true)

  function update(next: ChecklistState) {
    setState(next)
    setSaved(writeChecklist(site, next))
  }

  function toggle(id: string) {
    update({ ...state, done: state.done.includes(id) ? state.done.filter((item) => item !== id) : [...state.done, id] })
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-medium text-ink-900">
          Đã kiểm tra {state.done.length}/{CHECKLIST_TOTAL} mục
        </p>
        <button
          type="button"
          disabled={state.done.length === 0 && state.notes === ''}
          onClick={() => window.confirm('Xóa hết ô đã tích và ghi chú của vị trí này?') && update({ done: [], notes: '' })}
          className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50 disabled:opacity-50"
        >
          Xóa hết
        </button>
      </div>
      {!saved && (
        <p role="alert" className="text-xs text-red-600">
          Trình duyệt đang chặn lưu trữ: nội dung sẽ mất khi đóng trang.
        </p>
      )}
      <div className="flex flex-col gap-4">
        {SITE_CHECKLIST.map((group) => (
          <fieldset key={group.title} className="flex flex-col gap-2 border-t border-ink-100 pt-3 text-sm">
            <legend className="float-left mb-1 text-sm font-semibold text-ink-900">{group.title}</legend>
            {group.items.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-start gap-2 text-ink-700">
                <input type="checkbox" checked={state.done.includes(item.id)} onChange={() => toggle(item.id)} className="mt-1 accent-brand-600" />
                <span>{item.text}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <label className="flex flex-col gap-2 border-t border-ink-100 pt-3 text-sm font-semibold text-ink-900">
          Ghi chú
          <textarea
            value={state.notes}
            maxLength={2000}
            onChange={(event) => update({ ...state, notes: event.target.value })}
            className="min-h-32 flex-1 rounded-lg border border-ink-200 p-2 text-sm font-normal"
          />
        </label>
      </div>
    </>
  )
}

export default function ChecklistTool({ onTool }: MapToolProps) {
  const { sites } = useSites(TRAVEL_PARAM)
  const options = [
    ...SITE_KEYS.flatMap((key) => (sites[key].point && sites[key].raw ? [{ id: sites[key].raw, label: `${SITE_LABELS[key]} (${sites[key].raw})` }] : [])),
    { id: 'general', label: 'Danh sách chung' },
  ]
  const [selected, setSelected] = useState(options[0].id)
  const current = options.some((option) => option.id === selected) ? selected : options[0].id

  return (
    <ToolShell title="Khảo sát thực địa" onClose={() => onTool(null)}>
      <div role="group" aria-label="Vị trí khảo sát" className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button key={option.id} active={current === option.id} onClick={() => setSelected(option.id)}>
            {option.label}
          </Button>
        ))}
      </div>
      {options.length === 1 && <p className="text-xs text-ink-600">Chọn vị trí ở mục “So sánh 2 vị trí” để có danh sách riêng cho từng nơi.</p>}
      <Checklist key={current} site={current} />
    </ToolShell>
  )
}
