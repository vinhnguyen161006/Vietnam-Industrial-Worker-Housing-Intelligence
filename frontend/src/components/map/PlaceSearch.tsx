import { useEffect, useId, useMemo, useState } from 'react'

import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { searchCommunes } from '../../services/communeService'
import { FOCUS_PROVINCE } from '../../utils/focus'
import { searchPlaces } from '../../services/geocodeService'
import type { CommuneSummary } from '../../types/commune'
import type { ProvinceFeatureProperties } from '../../types/province'
import type { PlacePoint } from './PlaceMarker'

const UNIT_LABELS: Record<CommuneSummary['unit_type'], string> = {
  commune: 'Xã',
  ward: 'Phường',
  special_zone: 'Đặc khu',
}
const PLACE_MIN_LENGTH = 3

interface PlaceSearchProps {
  provinces: ProvinceFeatureProperties[]
  onSelect: (provinceCode: string, communeCode: string | null) => void
  onPlace: (place: PlacePoint) => void
}

interface Result {
  key: string
  title: string
  subtitle: string
  provinceCode: string | null
  communeCode: string | null
  point?: PlacePoint
}

function foldVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export default function PlaceSearch({ provinces, onSelect, onPlace }: PlaceSearchProps) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [communes, setCommunes] = useState<CommuneSummary[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [places, setPlaces] = useState<PlacePoint[]>([])
  const [placeStatus, setPlaceStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const debounced = useDebouncedValue(query.trim(), 250)

  useEffect(() => {
    if (debounced.length < 2) {
      setCommunes([])
      setStatus('idle')
      return
    }
    let cancelled = false
    setStatus('loading')
    searchCommunes(debounced, 8, FOCUS_PROVINCE)
      .then((page) => {
        if (cancelled) return
        setCommunes(page.items)
        setStatus('idle')
      })
      .catch(() => {
        if (cancelled) return
        setCommunes([])
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [debounced])

  const provinceName = useMemo(
    () => new Map(provinces.map((item) => [item.province_code, item.province_name])),
    [provinces],
  )

  const localResults = useMemo<Result[]>(() => {
    const needle = foldVietnamese(query)
    if (needle.length < 2) return []
    const provinceResults = provinces
      .filter((item) => foldVietnamese(item.province_name).includes(needle))
      .slice(0, 4)
      .map((item) => ({
        key: `p-${item.province_code}`,
        title: item.province_name,
        subtitle: item.unit_type === 'city' ? 'Thành phố' : 'Tỉnh',
        provinceCode: item.province_code,
        communeCode: null,
      }))
    const communeResults = communes.map((item) => ({
      key: `c-${item.commune_code}`,
      title: item.commune_name,
      subtitle: `${UNIT_LABELS[item.unit_type]} · ${provinceName.get(item.province_code) ?? item.province_code}`,
      provinceCode: item.province_code,
      communeCode: item.commune_code,
    }))
    return [...provinceResults, ...communeResults]
  }, [query, provinces, communes, provinceName])

  const wantsPlaces = debounced.length >= PLACE_MIN_LENGTH && status !== 'loading' && localResults.length === 0

  useEffect(() => {
    if (!wantsPlaces) {
      setPlaces([])
      setPlaceStatus('idle')
      return
    }
    const controller = new AbortController()
    setPlaceStatus('loading')
    searchPlaces(debounced, controller.signal)
      .then((hits) => {
        setPlaces(hits.map((hit) => ({ lng: hit.lng, lat: hit.lat, label: hit.label })))
        setPlaceStatus('idle')
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setPlaces([])
        setPlaceStatus('error')
      })
    return () => controller.abort()
  }, [debounced, wantsPlaces])

  const results = useMemo<Result[]>(
    () => [
      ...localResults,
      ...places.map((place) => ({
        key: `w-${place.lng},${place.lat}`,
        title: place.label,
        subtitle: 'Địa điểm (WeMap)',
        provinceCode: null,
        communeCode: null,
        point: place,
      })),
    ],
    [localResults, places],
  )

  const expanded = open && query.trim().length >= 2
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0))
  const busy = status === 'loading' || placeStatus === 'loading'
  const failed = status === 'error' || placeStatus === 'error'

  const choose = (result: Result) => {
    if (result.point) onPlace(result.point)
    else if (result.provinceCode) onSelect(result.provinceCode, result.communeCode)
    setQuery('')
    setOpen(false)
    setActive(0)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((index) => Math.min(index + 1, results.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && expanded && results[activeIndex]) {
      event.preventDefault()
      choose(results[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        type="search"
        role="combobox"
        aria-label="Tìm tỉnh, xã, phường"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && results[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        placeholder="Tìm tỉnh, xã, phường"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Kết quả tìm kiếm"
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-lg border border-ink-100 bg-white py-1 shadow-lg"
        >
          {results.map((result, index) => (
            <li
              key={result.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => {
                event.preventDefault()
                choose(result)
              }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer px-3 py-1.5 ${index === activeIndex ? 'bg-brand-50' : ''}`}
            >
              <p className="text-sm text-ink-900">{result.title}</p>
              <p className="text-xs text-ink-500">{result.subtitle}</p>
            </li>
          ))}
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-2 text-xs text-ink-500">
              {busy ? 'Đang tìm...' : failed ? 'Không tìm được, thử lại sau.' : 'Không có kết quả.'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
