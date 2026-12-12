import { useEffect, useState } from 'react'

import { fetchHealth } from '../services/healthService'
import type { HealthResponse } from '../types/health'

interface HealthState {
  data: HealthResponse | null
  loading: boolean
  error: string | null
}

export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ data: null, loading: true, error: null })

  useEffect(() => {
    let active = true
    fetchHealth()
      .then((data) => active && setState({ data, loading: false, error: null }))
      .catch((error: Error) => active && setState({ data: null, loading: false, error: error.message }))
    return () => {
      active = false
    }
  }, [])

  return state
}
