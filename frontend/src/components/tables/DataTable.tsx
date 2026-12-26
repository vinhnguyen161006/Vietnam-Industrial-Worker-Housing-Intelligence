import { type ReactNode, useMemo, useState } from 'react'

import { downloadCsv } from '../../utils/csv'

export interface Column<T> {
  key: string
  header: string
  value: (row: T) => string | number | null
  render?: (row: T) => ReactNode
  align?: 'left' | 'right'
}

interface DataTableProps<T> {
  title: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  fileName: string
  pageSize?: number
  onRowClick?: (row: T) => void
  emptyText?: string
  searchable?: boolean
}

export default function DataTable<T>({ title, columns, rows, rowKey, fileName, pageSize = 10, onRowClick, emptyText = 'Không có bản ghi nào', searchable = true }: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: string; descending: boolean } | null>(null)
  const [page, setPage] = useState(0)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) => columns.some((column) => String(column.value(row) ?? '').toLowerCase().includes(needle)))
  }, [rows, columns, query])

  const sorted = useMemo(() => {
    if (!sort) return filtered
    const column = columns.find((item) => item.key === sort.key)
    if (!column) return filtered
    const direction = sort.descending ? -1 : 1
    return [...filtered].sort((a, b) => {
      const left = column.value(a)
      const right = column.value(b)
      if (left === null && right === null) return 0
      if (left === null) return 1
      if (right === null) return -1
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * direction
      return String(left).localeCompare(String(right), 'vi') * direction
    })
  }, [filtered, sort, columns])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, pageCount - 1)
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize)

  function toggleSort(key: string) {
    setPage(0)
    setSort((previous) => (previous?.key === key ? (previous.descending ? null : { key, descending: true }) : { key, descending: false }))
  }

  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
      <div className="card-head flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">{title}</h2>
        <div className="flex items-center gap-2">
          {searchable && (
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(0)
              }}
              placeholder="Tìm trong bảng"
              aria-label={`Tìm trong bảng ${title}`}
              className="w-44 rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm"
            />
          )}
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                fileName,
                columns.map((column) => column.header),
                sorted.map((row) => columns.map((column) => column.value(row))),
              )
            }
            disabled={sorted.length === 0}
            className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50 disabled:opacity-50"
          >
            Xuất CSV
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-ink-500">
            <tr>
              {columns.map((column) => {
                const active = sort?.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
                    className={`py-1.5 pr-3 align-bottom font-medium ${column.align === 'right' ? 'text-right' : ''}`}
                  >
                    <button type="button" onClick={() => toggleSort(column.key)} className={`inline-flex items-center gap-1 hover:text-ink-900 ${column.align === 'right' ? 'text-right' : 'text-left'}`}>
                      {column.header}
                      <span aria-hidden="true">{active ? (sort.descending ? '▾' : '▴') : ''}</span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={onRowClick ? 'cursor-pointer hover:bg-brand-50' : undefined}
              >
                {columns.map((column, index) => (
                  <td key={column.key} className={`py-1.5 pr-3 ${index === 0 ? 'min-w-28' : ''} ${column.align === 'right' ? 'text-right tabular-nums' : ''}`}>
                    {column.render ? column.render(row) : (column.value(row) ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="py-6 text-center text-ink-500">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-ink-600">
        <span>
          {sorted.length === 0 ? '0' : `${current * pageSize + 1}–${Math.min(sorted.length, (current + 1) * pageSize)}`} / {sorted.length}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)} className="rounded-md border border-ink-200 px-2.5 py-1 disabled:opacity-40">
            Trước
          </button>
          <span>
            {current + 1} / {pageCount}
          </span>
          <button type="button" disabled={current >= pageCount - 1} onClick={() => setPage(current + 1)} className="rounded-md border border-ink-200 px-2.5 py-1 disabled:opacity-40">
            Sau
          </button>
        </div>
      </div>
    </section>
  )
}
