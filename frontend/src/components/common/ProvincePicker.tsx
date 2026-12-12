import { MAX_COMPARE_PROVINCES } from '../../utils/params'

export interface PickerOption {
  province_code: string
  province_name: string
}

interface ProvincePickerProps {
  options: PickerOption[]
  selected: string[]
  onChange: (codes: string[]) => void
  max?: number
}

export default function ProvincePicker({ options, selected, onChange, max = MAX_COMPARE_PROVINCES }: ProvincePickerProps) {
  const names = new Map(options.map((option) => [option.province_code, option.province_name]))

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selected.map((code) => {
        const name = names.get(code) ?? code
        return (
          <span
            key={code}
            className="inline-flex items-center gap-2 rounded-full bg-accent-600/10 px-3 py-1 text-sm text-slate-800"
          >
            {name}
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => onChange(selected.filter((item) => item !== code))}
              className="text-slate-500 hover:text-slate-900"
            >
              ×
            </button>
          </span>
        )
      })}
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <span className="sr-only">Add province to comparison</span>
        <select
          value=""
          disabled={selected.length >= max}
          onChange={(event) => {
            const code = event.target.value
            if (code) onChange([...selected, code])
          }}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-50"
        >
          <option value="">{selected.length >= max ? `Maximum ${max} provinces` : 'Add a province…'}</option>
          {options
            .filter((option) => !selected.includes(option.province_code))
            .map((option) => (
              <option key={option.province_code} value={option.province_code}>
                {option.province_name}
              </option>
            ))}
        </select>
      </label>
    </div>
  )
}
