import axios from 'axios'

import type { ApiErrorResponse } from '../types/common'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8010/api/v1',
  timeout: 15000,
})

export const TOKEN_KEY = 'viwhi_token'

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export class ApiError extends Error {
  status: number | null

  constructor(message: string, status: number | null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
      if (!error.response) {
        return Promise.reject(new ApiError('Không kết nối được máy chủ dữ liệu', null))
      }
      return Promise.reject(
        new ApiError(error.response.data?.error?.message ?? error.message, error.response.status),
      )
    }
    return Promise.reject(error instanceof Error ? error : new ApiError('Lỗi không xác định', null))
  },
)
