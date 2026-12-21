import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

export function useUrlFilters(keys: readonly string[]) {
  const [params, setParams] = useSearchParams()
  const get = useCallback((key: string) => params.get(key) ?? '', [params])
  const set = useCallback(
    (key: string, value: string) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if (value) next.set(key, value)
          else next.delete(key)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  const reset = useCallback(
    () =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          keys.forEach((key) => next.delete(key))
          return next
        },
        { replace: true },
      ),
    [setParams, keys],
  )
  return { get, set, reset }
}
