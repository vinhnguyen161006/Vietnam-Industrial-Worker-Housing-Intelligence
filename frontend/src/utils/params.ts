export const MAX_COMPARE_PROVINCES = 5

export function parseProvinceCodes(value: string | null): string[] {
  if (!value) return []
  const codes = value.split(',').filter((code) => /^\d{2}$/.test(code))
  return [...new Set(codes)].slice(0, MAX_COMPARE_PROVINCES)
}
