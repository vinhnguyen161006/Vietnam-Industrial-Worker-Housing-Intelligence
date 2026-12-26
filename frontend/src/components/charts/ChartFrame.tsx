import { useState, type ReactNode } from 'react'

interface ChartFrameProps {
  title: string
  subtitle?: string
  columns: string[]
  rows: (string | number)[][]
  children: ReactNode
  className?: string
}

export default function ChartFrame({ title, subtitle, columns, rows, children, className = '' }: ChartFrameProps) {
  const [showTable, setShowTable] = useState(false)
  return (
    <section aria-label={title} className={`flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card ${className}`}>
      <div className="card-head flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          {subtitle && <p className="text-xs text-ink-600">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((value) => !value)}
          aria-pressed={showTable}
          className="shrink-0 rounded-md border border-ink-200 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50"
        >
          {showTable ? 'Xem biểu đồ' : 'Xem bảng'}
        </button>
      </div>
      {showTable ? (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs text-ink-500">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="py-1.5 pr-3 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className={`py-1.5 pr-3 ${cellIndex > 0 ? 'tabular-nums text-ink-700' : 'text-ink-900'}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  )
}
