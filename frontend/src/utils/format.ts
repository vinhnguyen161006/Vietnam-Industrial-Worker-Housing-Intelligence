const integerFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimalFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function formatInteger(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : integerFormatter.format(value)
}

export function formatDecimal(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : decimalFormatter.format(value)
}

export function formatArea(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${decimalFormatter.format(value)} km²`
}
