import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

export interface ViewOption<T extends string> {
  key: T
  label: string
}

export function useView<T extends string>(views: readonly ViewOption<T>[], param = 'view') {
  const [params, setParams] = useSearchParams()
  const raw = params.get(param)
  const view = views.find((item) => item.key === raw)?.key ?? views[0].key
  const setView = useCallback(
    (next: T) =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous)
          if (next === views[0].key) copy.delete(param)
          else copy.set(param, next)
          return copy
        },
        { replace: true },
      ),
    [setParams, views, param],
  )
  return [view, setView] as const
}

interface ViewSwitcherProps<T extends string> {
  views: readonly ViewOption<T>[]
  value: T
  onChange: (value: T) => void
  label?: string
}

export default function ViewSwitcher<T extends string>({ views, value, onChange, label = 'Góc nhìn' }: ViewSwitcherProps<T>) {
  return (
    <div className="mb-5">
      <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-ink-100/70 p-1">
        {views.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={value === item.key}
            onClick={() => onChange(item.key)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${value === item.key ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-600 hover:text-ink-900'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly ViewOption<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-0.5 rounded-md bg-ink-100/70 p-0.5 text-xs">
      {options.map((item) => (
        <button
          key={item.key}
          type="button"
          role="radio"
          aria-checked={value === item.key}
          onClick={() => onChange(item.key)}
          className={`whitespace-nowrap rounded px-2.5 py-1 font-medium ${value === item.key ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-600 hover:text-ink-900'}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
