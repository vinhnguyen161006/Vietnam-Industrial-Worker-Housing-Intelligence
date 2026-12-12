export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface ApiErrorBody {
  code: string
  message: string
  details: unknown[] | null
}

export interface ApiErrorResponse {
  error: ApiErrorBody
}
