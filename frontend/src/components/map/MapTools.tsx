import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react'

import type { MapToolKey, MapToolProps } from './ToolShell'

const MAIN_TOOLS: { key: MapToolKey; label: string }[] = [
  { key: 'route', label: 'Chỉ đường' },
  { key: 'reach', label: 'Quanh điểm này' },
  { key: 'measure', label: 'Đo khoảng cách' },
]
const ANALYSIS_TOOLS: { key: MapToolKey; label: string }[] = [
  { key: 'gap', label: 'Khoảng trống thị trường' },
  { key: 'suggest', label: 'Gợi ý địa điểm' },
  { key: 'sites', label: 'So sánh 2 vị trí' },
  { key: 'density', label: 'Mật độ' },
  { key: 'grid', label: 'Lưới 250 m' },
  { key: 'checklist', label: 'Khảo sát thực địa' },
  { key: 'plans', label: 'Phương án đã lưu' },
]
const PANELS: Record<Exclude<MapToolKey, 'measure'>, ComponentType<MapToolProps>> = {
  route: lazy(() => import('../spatial/RouteTool')),
  reach: lazy(() => import('../spatial/ReachTool')),
  gap: lazy(() => import('../spatial/GapTool')),
  suggest: lazy(() => import('../spatial/SuggestTool')),
  sites: lazy(() => import('../spatial/SiteCompareTool')),
  density: lazy(() => import('../spatial/DensityTool')),
  grid: lazy(() => import('../spatial/GridTool')),
  checklist: lazy(() => import('../spatial/ChecklistTool')),
  plans: lazy(() => import('../spatial/PlansTool')),
}

export function readTool(raw: string | null): MapToolKey | null {
  return [...MAIN_TOOLS, ...ANALYSIS_TOOLS].find((item) => item.key === raw)?.key ?? null
}

export function ActiveTool({ tool, ...props }: MapToolProps & { tool: MapToolKey | null }) {
  if (tool === null || tool === 'measure') return null
  const Panel = PANELS[tool]
  return (
    <Suspense fallback={null}>
      <Panel {...props} />
    </Suspense>
  )
}

function buttonClass(active: boolean) {
  return `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium md:text-sm ${active ? 'bg-brand-600 text-white' : 'text-ink-700 hover:bg-ink-50'}`
}

export function MapToolbar({ tool, onTool }: { tool: MapToolKey | null; onTool: (tool: MapToolKey | null) => void }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const analysis = ANALYSIS_TOOLS.find((item) => item.key === tool)

  useEffect(() => {
    if (!open) return
    function dismiss(event: PointerEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', dismiss)
    }
  }, [open])

  return (
    <div role="toolbar" aria-label="Công cụ bản đồ" className="absolute left-3 right-3 top-16 z-[990] flex flex-wrap gap-1 rounded-xl bg-white/95 p-1 shadow-lg md:left-[19.5rem] md:right-auto md:top-3">
      {MAIN_TOOLS.map((item) => (
        <button key={item.key} type="button" aria-pressed={tool === item.key} onClick={() => onTool(tool === item.key ? null : item.key)} className={buttonClass(tool === item.key)}>
          {item.label}
        </button>
      ))}
      <div ref={menu} className="relative">
        <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className={buttonClass(Boolean(analysis))}>
          {analysis ? analysis.label : 'Phân tích'} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
        {open && (
          <div role="group" aria-label="Công cụ phân tích" className="absolute right-0 top-full mt-2 flex w-56 flex-col rounded-xl bg-white p-1 shadow-lg md:left-0 md:right-auto">
            {ANALYSIS_TOOLS.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={tool === item.key}
                onClick={() => {
                  setOpen(false)
                  onTool(tool === item.key ? null : item.key)
                }}
                className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${tool === item.key ? 'bg-brand-600 text-white' : 'text-ink-700 hover:bg-ink-50'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
