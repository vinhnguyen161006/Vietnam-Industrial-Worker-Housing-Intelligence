export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0
  const position = (sorted.length - 1) * q
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

export function boxStats(values: number[]): [number, number, number, number, number] {
  const sorted = [...values].sort((a, b) => a - b)
  return [sorted[0] ?? 0, quantile(sorted, 0.25), quantile(sorted, 0.5), quantile(sorted, 0.75), sorted[sorted.length - 1] ?? 0]
}

export function niceStep(raw: number): number {
  if (raw <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power
}

export interface Bin {
  from: number
  to: number
  count: number
}

export function equalBins(values: number[], target = 8): Bin[] {
  if (values.length === 0) return []
  const step = niceStep(Math.max(...values) / target)
  const bins: Bin[] = []
  for (let from = 0; from <= Math.max(...values); from += step) bins.push({ from, to: from + step, count: 0 })
  values.forEach((value) => {
    const index = Math.min(bins.length - 1, Math.floor(value / step))
    bins[index].count += 1
  })
  return bins
}

export function bandCounts(values: number[], edges: number[]): number[] {
  const counts = new Array(edges.length + 1).fill(0)
  values.forEach((value) => {
    const index = edges.findIndex((edge) => value < edge)
    counts[index === -1 ? edges.length : index] += 1
  })
  return counts
}

export function topShare(values: number[], n: number): number {
  const total = sum(values)
  if (total <= 0) return 0
  return sum([...values].sort((a, b) => b - a).slice(0, n)) / total
}

export function lorenzPoints(values: number[]): [number, number][] {
  const sorted = values.filter((value) => value >= 0).sort((a, b) => a - b)
  const total = sum(sorted)
  const points: [number, number][] = [[0, 0]]
  let running = 0
  sorted.forEach((value, index) => {
    running += value
    points.push([((index + 1) / sorted.length) * 100, total ? (running / total) * 100 : 0])
  })
  return points
}

export function gini(values: number[]): number {
  const points = lorenzPoints(values)
  let area = 0
  for (let index = 1; index < points.length; index += 1) {
    const [x0, y0] = points[index - 1]
    const [x1, y1] = points[index]
    area += ((x1 - x0) / 100) * ((y0 + y1) / 200)
  }
  return points.length > 1 ? 1 - 2 * area : 0
}

export function ecdfPoints(values: number[]): [number, number][] {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.map((value, index) => [value, ((index + 1) / sorted.length) * 100])
}
