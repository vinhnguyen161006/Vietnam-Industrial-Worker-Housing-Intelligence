export type Ramp = 'teal' | 'orange' | 'blue'

export const RAMPS: Record<Ramp, string[]> = {
  teal: ['#d5efeb', '#8fd3c9', '#3aa798', '#17776c', '#0a4a44'],
  orange: ['#fde7d4', '#f8b682', '#ee8240', '#c4561a', '#7c330b'],
  blue: ['#dce9f8', '#9fc4ee', '#5e98da', '#2b6bb9', '#123f7a'],
}

export const CHOROPLETH_COLORS = RAMPS.teal
export const NO_DATA_COLOR = '#e3e7ee'

export function classColor(index: number, classCount: number, ramp: Ramp = 'teal'): string {
  const colors = RAMPS[ramp]
  if (classCount <= 1) return colors[colors.length - 1]
  return colors[Math.round((index * (colors.length - 1)) / (classCount - 1))]
}

export const CHOROPLETH_CLASSES = CHOROPLETH_COLORS.length
export const SELECTED_STROKE = '#0b1b33'
