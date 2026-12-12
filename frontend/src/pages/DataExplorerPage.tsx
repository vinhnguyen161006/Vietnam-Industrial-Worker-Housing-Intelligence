import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import AsyncBlock from '../components/common/AsyncBlock'
import DatasetMeta from '../components/common/DatasetMeta'
import PopulationTable from '../components/tables/PopulationTable'
import { useAsync } from '../hooks/useAsync'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { fetchPopulation } from '../services/populationService'
import type { PopulationQuery, SortField, SortOrder, UnitType } from '../types/population'
import { formatInteger } from '../utils/format'

const SORT_FIELDS: SortField[] = ['province_code', 'province_name', 'population', 'population_density', 'area_km2']
const PAGE_SIZES = [10, 20, 50]
const NUMERIC_SORTS: SortField[] = ['population', 'population_density', 'area_km2']

function parseSort(value: string | null): SortField {
  return SORT_FIELDS.find((field) => field === value) ?? 'province_code'
}

function parseOrder(value: string | null): SortOrder {
  return value === 'desc' ? 'desc' : 'asc'
}

function parseUnit(value: string | null): 'all' | UnitType {
  return value === 'province' || value === 'city' ? value : 'all'
}

function parsePage(value: string | null): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1
}

function parseSize(value: string | null): number {
  const parsed = Number(value)
  return PAGE_SIZES.includes(parsed) ? parsed : 20
}

export default function DataExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const q = searchParams.get('q') ?? ''
  const unit = parseUnit(searchParams.get('unit'))
  const sort = parseSort(searchParams.get('sort'))
  const order = parseOrder(searchParams.get('order'))
  const page = parsePage(searchParams.get('page'))
  const size = parseSize(searchParams.get('size'))

  const [draft, setDraft] = useState(q)
  const debouncedDraft = useDebouncedValue(draft, 300)

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          Object.entries(changes).forEach(([key, value]) => {
            if (value === null || value === '') next.delete(key)
            else next.set(key, value)
          })
          return next
        },
        { replace },
      )
    },
    [setSearchParams],
  )

  useEffect(() => {
    const trimmed = debouncedDraft.trim()
    if (trimmed !== q) update({ q: trimmed || null, page: null }, true)
  }, [debouncedDraft, q, update])

  const query: PopulationQuery = {
    q: q || undefined,
    unit_type: unit === 'all' ? undefined : unit,
    sort_by: sort,
    order,
    page,
    page_size: size,
  }
  const table = useAsync(() => fetchPopulation(query), [q, unit, sort, order, page, size])

  function handleSort(field: SortField) {
    if (field === sort) {
      update({ sort: field, order: order === 'asc' ? 'desc' : 'asc', page: null })
      return
    }
    update({ sort: field, order: NUMERIC_SORTS.includes(field) ? 'desc' : 'asc', page: null })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
          Search provinces
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Name or code, accents optional"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-accent-500 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Unit type
          <select
            value={unit}
            onChange={(event) => update({ unit: event.target.value === 'all' ? null : event.target.value, page: null })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">All</option>
            <option value="province">Province</option>
            <option value="city">City</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Rows per page
          <select
            value={size}
            onChange={(event) => update({ size: event.target.value === '20' ? null : event.target.value, page: null })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {PAGE_SIZES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AsyncBlock
        state={table}
        loadingText="Loading provinces..."
        emptyText="No province matches the current filters."
        isEmpty={(data) => data.total === 0}
      >
        {(data) => {
          const pages = Math.max(1, Math.ceil(data.total / data.page_size))
          return (
            <>
              <PopulationTable items={data.items} sort={sort} order={order} onSort={handleSort} />
              <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
                <p>
                  Page {data.page} of {pages} · {formatInteger(data.total)} provinces
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={data.page <= 1}
                    onClick={() => update({ page: data.page - 1 <= 1 ? null : String(data.page - 1) })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={data.page >= pages}
                    onClick={() => update({ page: String(data.page + 1) })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </nav>
              <DatasetMeta meta={data.meta} />
            </>
          )
        }}
      </AsyncBlock>
    </div>
  )
}
