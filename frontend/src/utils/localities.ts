export interface Locality {
  code: string
  name: string
}

export const LOCALITIES: Locality[] = [
  { code: '24', name: 'Bắc Ninh' },
  { code: '31', name: 'Hải Phòng' },
  { code: '75', name: 'Đồng Nai' },
]

export const DEFAULT_LOCALITY = LOCALITIES[0].code

export function parseLocality(value: string | null): string {
  return LOCALITIES.some((locality) => locality.code === value) ? (value as string) : DEFAULT_LOCALITY
}
