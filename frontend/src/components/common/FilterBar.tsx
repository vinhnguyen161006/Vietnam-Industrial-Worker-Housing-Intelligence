import type { ReactNode } from 'react'

interface Option {
  value: string
  label: string
}

interface FilterSelectProps {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  allLabel?: string
}

export function FilterSelect({ label, value, options, onChange, allLabel = 'Tất cả' }: FilterSelectProps) {
  return (
    <label className="flex min-w-36 flex-col gap-1 text-xs font-medium text-ink-600">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

interface FilterNumberProps {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

export function FilterNumber({ label, value, onChange, placeholder }: FilterNumberProps) {
  return (
    <label className="flex w-32 flex-col gap-1 text-xs font-medium text-ink-600">
      {label}
      <input
        type="number"
        min={0}
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900"
      />
    </label>
  )
}

export default function FilterBar({ children, onReset }: { children: ReactNode; onReset: () => void }) {
  return (
    <div role="search" aria-label="Bộ lọc" className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-ink-100 bg-white p-3 shadow-card">
      {children}
      <button
        type="button"
        onClick={onReset}
        className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
      >
        Đặt lại bộ lọc
      </button>
    </div>
  )
}
