import { useAsync } from './useAsync'
import { fetchCommunes } from '../services/communeService'
import { FOCUS_PROVINCE } from '../utils/focus'

export function useCommuneOptions() {
  const result = useAsync(() => fetchCommunes(FOCUS_PROVINCE), [])
  const options = (result.data?.items ?? [])
    .map((item) => ({ value: item.commune_code, label: item.commune_name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
  return { ...result, options }
}
