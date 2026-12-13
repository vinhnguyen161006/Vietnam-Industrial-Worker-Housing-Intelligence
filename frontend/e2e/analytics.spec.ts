import { expect, expectHeading, formatInteger, getJson, test } from './helpers'

interface Page<T> {
  items: T[]
  total: number
}

interface Province {
  province_name: string
  population: number | null
}

interface Demand {
  status: string
  parks: { name: string; demand: number }[]
}

const CHARTS = [
  'Dân số theo tỉnh, thành phố',
  'Dân số và mật độ',
  'Mật độ dân số các xã, phường',
  'Chỗ ở cho công nhân theo khu công nghiệp',
  'Xã, phường thiếu chỗ ở nhiều nhất',
]

test('the analytics page shows five different charts', async ({ page, watch }) => {
  await page.goto('/analytics')
  await expectHeading(page, 'Phân tích')
  for (const title of CHARTS) {
    await expect(page.getByRole('region', { name: title })).toBeVisible()
  }
})

test('the treemap table lists every province, largest first, from the API', async ({ page, request, watch }) => {
  const provinces = await getJson<Page<Province>>(request, '/provinces?page_size=100')
  const ranked = provinces.items.filter((item) => item.population !== null).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))
  await page.goto('/analytics')
  const chart = page.getByRole('region', { name: 'Dân số theo tỉnh, thành phố' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  const rows = chart.locator('tbody tr')
  await expect(rows).toHaveCount(ranked.length)
  await expect(rows.first()).toContainText(ranked[0].province_name)
  await expect(rows.first()).toContainText(formatInteger(ranked[0].population ?? 0))
  await chart.getByRole('button', { name: 'Xem biểu đồ' }).click()
  await expect(chart.locator('table')).toHaveCount(0)
})

test('switching locality shows that locality’s parks', async ({ page, request, watch }) => {
  const demand = await getJson<Demand>(request, '/demand?province=31&r=0.6&T=30&k=1.3&persons_per_unit=2.5')
  const biggest = [...demand.parks].sort((a, b) => b.demand - a.demand)[0]
  await page.goto('/analytics')
  await page.getByRole('group', { name: 'Địa phương' }).getByRole('button', { name: 'Hải Phòng' }).click()
  const chart = page.getByRole('region', { name: 'Chỗ ở cho công nhân theo khu công nghiệp' })
  await expect(chart).toContainText('Hải Phòng')
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  await expect(chart.locator('tbody tr').first()).toContainText(biggest.name)
})
