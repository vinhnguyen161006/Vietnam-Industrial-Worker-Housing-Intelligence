import axios from 'axios'

import type { ApiErrorResponse } from '../types/common'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1',
  timeout: 15000,
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
      if (!error.response) {
        return Promise.reject(new Error('Cannot reach the API server'))
      }
      return Promise.reject(new Error(error.response.data?.error?.message ?? error.message))
    }
    return Promise.reject(error instanceof Error ? error : new Error('Unexpected error'))
  },
)
