import type { RankingMetric } from '../types/population'
import { formatArea, formatInteger } from './format'

export const METRIC_LABELS: Record<RankingMetric, string> = {
  population: 'Population',
  population_density: 'Density',
  area_km2: 'Area',
}

export const METRIC_UNITS: Record<RankingMetric, string> = {
  population: 'persons',
  population_density: 'persons/km²',
  area_km2: 'km²',
}

export function formatMetric(metric: RankingMetric, value: number | null | undefined): string {
  if (metric === 'area_km2') return formatArea(value)
  return formatInteger(value)
}
