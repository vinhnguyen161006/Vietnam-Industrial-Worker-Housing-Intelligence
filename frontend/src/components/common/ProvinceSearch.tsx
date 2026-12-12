import { useMemo, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAsync } from '../../hooks/useAsync'
import { fetchProvinces } from '../../services/provinceService'
import { normalizeSearch } from '../../utils/text'

const MAX_RESULTS = 8

export default function ProvinceSearch() {
  const navigate = useNavigate()
  const provinces = useAsync(fetchProvinces, [])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const matches = useMemo(() => {
    const needle = normalizeSearch(query)
    if (!needle || !provinces.data) return []
    return provinces.data.items
      .filter(
        (province) =>
          normalizeSearch(province.province_name).includes(needle) ||
          normalizeSearch(province.province_name_en).includes(needle) ||
          province.province_code.includes(needle),
      )
      .slice(0, MAX_RESULTS)
  }, [query, provinces.data])

  function choose(code: string) {
    setQuery('')
    setOpen(false)
    setActive(0)
    navigate(`/map?province=${code}`)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, matches.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter') {
      const target = matches[active]
      if (target) {
        event.preventDefault()
        choose(target.province_code)
      }
    } else if (event.key === 'Escape') {
      setQuery('')
      setOpen(false)
    }
  }

  const showDropdown = open && query.trim().length > 0

  return (
    <div className="relative w-72">
      <input
        type="search"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls="province-search-results"
        aria-autocomplete="list"
        placeholder="Search province..."
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-accent-500 focus:outline-none"
      />
      {showDropdown && (
        <ul
          id="province-search-results"
          role="listbox"
          className="absolute z-[1000] mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          {provinces.loading && <li className="px-3 py-2 text-slate-500">Loading provinces...</li>}
          {provinces.error && <li className="px-3 py-2 text-red-600">Search unavailable: {provinces.error}</li>}
          {provinces.data && matches.length === 0 && (
            <li className="px-3 py-2 text-slate-500">No province found</li>
          )}
          {matches.map((province, index) => (
            <li
              key={province.province_code}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault()
                choose(province.province_code)
              }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer px-3 py-2 ${index === active ? 'bg-accent-500 text-white' : 'text-slate-800'}`}
            >
              {province.province_name}
              <span className={`ml-2 text-xs ${index === active ? 'text-white/80' : 'text-slate-500'}`}>
                {province.province_name_en} · {province.province_code}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
