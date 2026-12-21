import { useNavigate } from 'react-router-dom'

import type { MatrixRow } from '../../types/platform'
import { formatDecimal, formatInteger } from '../../utils/format'
import DataTable, { type Column } from './DataTable'

interface MatrixTableProps {
  title: string
  rows: MatrixRow[]
  codes: string[]
  labels: Record<string, string>
  totalHeader: string
  fileName: string
}

export default function MatrixTable({ title, rows, codes, labels, totalHeader, fileName }: MatrixTableProps) {
  const navigate = useNavigate()
  const columns: Column<MatrixRow>[] = [
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'total', header: totalHeader, value: (row) => row.total, align: 'right', render: (row) => formatInteger(row.total) },
    { key: 'density', header: 'Số lượng/km²', value: (row) => row.per_km2, align: 'right', render: (row) => formatDecimal(row.per_km2) },
    ...codes.map<Column<MatrixRow>>((code) => ({
      key: code,
      header: labels[code] ?? code,
      value: (row) => row.counts[code] ?? 0,
      align: 'right',
      render: (row) => formatInteger(row.counts[code] ?? 0),
    })),
  ]
  return <DataTable title={title} columns={columns} rows={rows} rowKey={(row) => row.commune_code} fileName={fileName} onRowClick={(row) => navigate(`/map?commune=${row.commune_code}`)} />
}
