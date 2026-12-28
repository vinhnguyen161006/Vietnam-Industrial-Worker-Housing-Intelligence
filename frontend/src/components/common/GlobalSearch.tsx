import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { searchAll } from '../../services/platformService'
import type { SearchItem } from '../../types/platform'

const TYPE_LABELS: Record<SearchItem['type'], string> = {
  commune: 'Xã, phường',
  poi: 'Điểm quan tâm',
  company: 'Doanh nghiệp',
  road: 'Đường',
}
const TYPE_ORDER: SearchItem['type'][] = ['commune', 'poi', 'company', 'road']
const PARAM_BY_TYPE: Record<SearchItem['type'], string> = { commune: 'commune', poi: 'poi', company: 'company', road: 'road' }

interface GlobalSearchProps {
  label?: string
  placeholder?: string
  onChoose?: (item: SearchItem) => void
}

export default function GlobalSearch({ label = 'Tìm kiếm', placeholder = 'Tìm xã, phường, điểm, doanh nghiệp, đường', onChoose }: GlobalSearchProps) {
  const navigate = useNavigate()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<SearchItem[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const container = useRef<HTMLDivElement>(null)
  const debounced = useDebouncedValue(query.trim(), 250)

  useEffect(() => {
    if (debounced.length < 2) {
      setItems([])
      setState('idle')
      return
    }
    let current = true
    setState('loading')
    searchAll(debounced)
      .then((result) => {
        if (!current) return
        setItems(TYPE_ORDER.flatMap((type) => result.filter((item) => item.type === type)))
        setState('idle')
      })
      .catch(() => {
        if (current) setState('error')
      })
    return () => {
      current = false
    }
  }, [debounced])

  useEffect(() => {
    function close(event: MouseEvent) {
      if (container.current && !container.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function choose(item: SearchItem) {
    setOpen(false)
    setQuery('')
    setItems([])
    if (onChoose) onChoose(item)
    else navigate(`/map?${PARAM_BY_TYPE[item.type]}=${encodeURIComponent(item.id)}`)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(items.length - 1, value + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, value - 1))
    } else if (event.key === 'Enter' && items[active]) {
      event.preventDefault()
      choose(items[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && debounced.length >= 2

  return (
    <div ref={container} className="relative w-full max-w-md">
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-label={label}
        aria-autocomplete="list"
        value={query}
        placeholder={placeholder}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400"
      />
      {showList && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-[1300] mt-1 max-h-96 overflow-y-auto rounded-xl border border-ink-100 bg-white py-1 shadow-lg">
          {state === 'loading' && <li className="px-3 py-2 text-sm text-ink-500">Đang tìm...</li>}
          {state === 'error' && <li className="px-3 py-2 text-sm text-red-600">Không tìm được. Thử lại sau</li>}
          {state === 'idle' && items.length === 0 && <li className="px-3 py-2 text-sm text-ink-500">Không có kết quả</li>}
          {state === 'idle' &&
            items.map((item, index) => {
              const first = index === 0 || items[index - 1].type !== item.type
              return (
                <li key={`${item.type}-${item.id}`} role="presentation">
                  {first && <p className="px-3 pb-0.5 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">{TYPE_LABELS[item.type]}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    onClick={() => choose(item)}
                    className={`flex w-full flex-col px-3 py-1.5 text-left text-sm ${index === active ? 'bg-brand-50' : 'hover:bg-ink-50'}`}
                  >
                    <span className="min-w-0 break-words font-medium text-ink-900">{item.name}</span>
                    {item.subtitle && <span className="min-w-0 break-words text-xs text-ink-500">{item.subtitle}</span>}
                  </button>
                </li>
              )
            })}
        </ul>
      )}
    </div>
  )
}
