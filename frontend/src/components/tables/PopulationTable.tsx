import { Link } from 'react-router-dom'

import type { PopulationRecord, SortField, SortOrder } from '../../types/population'
import { formatArea, formatDecimal, formatInteger } from '../../utils/format'

interface PopulationTableProps {
  items: PopulationRecord[]
  sort: SortField
  order: SortOrder
  onSort: (field: SortField) => void
}

interface ColumnDef {
  field: SortField | null
  label: string
  align: 'left' | 'right'
}

const COLUMNS: ColumnDef[] = [
  { field: 'province_code', label: 'Code', align: 'left' },
  { field: 'province_name', label: 'Province', align: 'left' },
  { field: null, label: 'Type', align: 'left' },
  { field: 'population', label: 'Population', align: 'right' },
  { field: 'area_km2', label: 'Area', align: 'right' },
  { field: 'population_density', label: 'Density (persons/km²)', align: 'right' },
  { field: null, label: 'Population rank', align: 'right' },
]

export default function PopulationTable({ items, sort, order, onSort }: PopulationTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {COLUMNS.map((column) => {
              const sorted = column.field !== null && column.field === sort
              return (
                <th
                  key={column.label}
                  scope="col"
                  aria-sort={sorted ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={`px-4 py-3 font-medium ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {column.field ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.field as SortField)}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {column.label}
                      <span aria-hidden="true">{sorted ? (order === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => (
            <tr key={item.province_code} className="cursor-pointer hover:bg-slate-50">
              <td className="px-4 py-2 font-mono text-xs text-slate-600">{item.province_code}</td>
              <td className="px-4 py-2 font-medium">
                <Link to={`/provinces/${item.province_code}`} className="text-slate-900 hover:text-accent-600 hover:underline">
                  {item.province_name}
                </Link>
                <span className="ml-2 text-xs text-slate-500">{item.province_name_en}</span>
              </td>
              <td className="px-4 py-2 capitalize text-slate-600">{item.unit_type}</td>
              <td className="px-4 py-2 text-right tabular-nums">{formatInteger(item.population)}</td>
              <td className="px-4 py-2 text-right tabular-nums">{formatArea(item.area_km2)}</td>
              <td className="px-4 py-2 text-right tabular-nums">{formatDecimal(item.population_density)}</td>
              <td className="px-4 py-2 text-right tabular-nums">{item.population_rank ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
