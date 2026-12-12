import type { ReactNode } from 'react'

interface StatusPanelProps {
  tone?: 'neutral' | 'error'
  children: ReactNode
  action?: { label: string; onClick: () => void }
}

export default function StatusPanel({ tone = 'neutral', children, action }: StatusPanelProps) {
  const textClass = tone === 'error' ? 'text-red-600' : 'text-slate-600'
  return (
    <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <p className={`text-sm ${textClass}`}>{children}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="rounded-lg bg-accent-600 px-4 py-2 text-sm font-medium text-white hover:bg-accent-500"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
