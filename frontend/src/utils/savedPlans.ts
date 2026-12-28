import { sitesOnly } from './sites'

export interface SavedPlan {
  id: string
  name: string
  query: string
  savedAt: string
}

const KEY = 'site-plans'

export function readPlans(): SavedPlan[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter((item): item is SavedPlan => ['id', 'name', 'query', 'savedAt'].every((key) => typeof item?.[key] === 'string'))
  } catch {
    return []
  }
}

export function writePlans(plans: SavedPlan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(plans))
    return true
  } catch {
    return false
  }
}

export function planQuery(params: URLSearchParams): string {
  return sitesOnly(params).toString()
}
