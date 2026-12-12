export function quantileBreaks(values: number[], classes: number): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 0) return []
  const breaks: number[] = []
  for (let step = 1; step < classes; step += 1) {
    const index = Math.min(sorted.length - 1, Math.floor((step * sorted.length) / classes) - 1)
    breaks.push(sorted[Math.max(0, index)])
  }
  return breaks
}

export function classIndex(value: number, breaks: number[]): number {
  const index = breaks.findIndex((limit) => value <= limit)
  return index === -1 ? breaks.length : index
}
