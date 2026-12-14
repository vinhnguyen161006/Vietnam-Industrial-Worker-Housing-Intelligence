import type { ProvinceOption } from '../../hooks/useProvinceOptions'

interface ProvinceSelectProps {
  value: string
  onChange: (code: string) => void
  options: ProvinceOption[]
  allLabel?: string
  label?: string
}

export default function ProvinceSelect({ value, onChange, options, allLabel, label = 'Tỉnh, thành phố' }: ProvinceSelectProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-700">
      <span className="shrink-0">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 rounded-md border border-ink-200 bg-white px-2 py-1.5 text-sm text-ink-900"
      >
        {allLabel && <option value="">{allLabel}</option>}
        {options.map((item) => (
          <option key={item.code} value={item.code}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  )
}
