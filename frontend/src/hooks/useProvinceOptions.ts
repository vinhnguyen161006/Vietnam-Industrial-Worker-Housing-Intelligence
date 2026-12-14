import { useMemo } from 'react'

import { fetchProvinces } from '../services/provinceService'
import { useAsync } from './useAsync'

export interface ProvinceOption {
  code: string
  name: string
}

export function useProvinceOptions(): { options: ProvinceOption[]; names: Map<string, string> } {
  const provinces = useAsync(fetchProvinces, [])
  return useMemo(() => {
    const options = (provinces.data?.items ?? [])
      .map((item) => ({ code: item.province_code, name: item.province_name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    return { options, names: new Map(options.map((item) => [item.code, item.name])) }
  }, [provinces.data])
}
