import { useCallback, useEffect, useState, type DependencyList } from 'react'

import { ApiError } from '../services/api'

export interface AsyncState<T> {
  data: T | null
  loading: boolean
  error: string | null
  errorStatus: number | null
  reload: () => void
}

export function useAsync<T>(load: () => Promise<T>, deps: DependencyList, discardStale = false): AsyncState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loadedDeps, setLoadedDeps] = useState<DependencyList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    setErrorStatus(null)
    load()
      .then((result) => {
        if (active) {
          setData(result)
          setLoadedDeps(deps)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setData(null)
          setError(err instanceof Error ? err.message : 'Lỗi không xác định')
          setErrorStatus(err instanceof ApiError ? err.status : null)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [...deps, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  const fresh = !discardStale || (loadedDeps !== null && loadedDeps.length === deps.length && loadedDeps.every((value, index) => Object.is(value, deps[index])))

  return { data: fresh ? data : null, loading, error, errorStatus, reload }
}
