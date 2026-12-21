const integerFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const decimalFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

export function formatInteger(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : integerFormatter.format(value)
}

export function formatDecimal(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : decimalFormatter.format(value)
}

export function formatArea(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${decimalFormatter.format(value)} km²`
}

export function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${decimalFormatter.format(value * 100)}%`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN')
}
