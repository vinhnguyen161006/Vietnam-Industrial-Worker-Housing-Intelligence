import { type ReactNode, useState } from 'react'

import type { LatLng } from '../../types/market'
import type { FitPadding } from './FitBounds'
import type { Ramp } from './choropleth'

export type MapToolKey = 'route' | 'reach' | 'measure' | 'sites' | 'gap' | 'suggest' | 'density' | 'grid' | 'checklist' | 'plans'
export type OpenTool = (tool: MapToolKey | null, point?: LatLng) => void

export interface MapFill {
  values: Record<string, number | null>
  title: string
  ramp: Ramp
  format: (value: number) => string
}

export interface MapToolProps {
  onTool: OpenTool
  onFill: (fill: MapFill | null) => void
}

export function mapPadding(): FitPadding {
  if (window.innerWidth >= 1100) return { top: 70, bottom: 70, left: 320, right: 360 }
  if (window.innerWidth >= 768) return { top: 70, bottom: 70, left: 20, right: 360 }
  return { top: 130, bottom: Math.round(window.innerHeight * 0.5), left: 30, right: 30 }
}

const HEADER_BUTTON = 'rounded-md px-2 py-1 text-ink-500 hover:bg-ink-50'

interface ToolShellProps {
  title: string
  onClose: () => void
  onReset?: () => void
  drawer?: ReactNode
  children: ReactNode
}

export default function ToolShell({ title, onClose, onReset, drawer, children }: ToolShellProps) {
  const [open, setOpen] = useState(false)
  const shown = open && Boolean(drawer)
  return (
    <>
      <aside
        aria-label={title}
        className={`absolute inset-x-3 bottom-3 z-[1000] flex max-h-[50%] flex-col gap-3 overflow-y-auto rounded-xl bg-white/95 p-4 [&>*]:shrink-0 text-sm leading-normal text-ink-800 shadow-lg backdrop-blur md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:w-80 ${shown ? 'md:max-h-[calc(45%-1.5rem)]' : 'md:max-h-[calc(100%-7.5rem)]'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          <div className="flex shrink-0 items-center gap-1">
            {onReset && (
              <button type="button" onClick={onReset} className="rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50">
                Đặt lại
              </button>
            )}
            <button type="button" onClick={onClose} aria-label={`Đóng ${title.toLowerCase()}`} className={HEADER_BUTTON}>
              ✕
            </button>
          </div>
        </div>
        {children}
        {drawer && !open && (
          <button type="button" onClick={() => setOpen(true)} className="sticky bottom-0 mr-12 rounded-lg md:mr-0 bg-brand-600 px-3 py-1.5 text-sm font-medium text-white shadow hover:bg-brand-700">
            Mở bảng và biểu đồ
          </button>
        )}
      </aside>
      {shown && (
        <section aria-label={`Bảng và biểu đồ: ${title}`} className="absolute inset-x-3 bottom-3 z-[1010] flex h-[75%] flex-col rounded-xl bg-white text-sm leading-normal text-ink-800 shadow-lg md:h-[55%]">
          <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-2">
            <h2 className="text-base font-semibold text-ink-900">{title}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng bảng và biểu đồ" className={HEADER_BUTTON}>
              ✕
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 [&>*]:shrink-0">{drawer}</div>
        </section>
      )}
    </>
  )
}
