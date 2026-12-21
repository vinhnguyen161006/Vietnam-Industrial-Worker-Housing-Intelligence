import { expect, formatInteger, getJson, test, waitForMap, type Overview } from './helpers'

test('the KPI cards match the API', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/dashboard')
  const main = page.locator('main')
  await expect(main.getByRole('link', { name: 'Điểm quan tâm' }).first()).toContainText(formatInteger(overview.kpis.pois))
  await expect(main.getByRole('link', { name: 'Doanh nghiệp' }).first()).toContainText(formatInteger(overview.kpis.companies))
  await expect(main.getByRole('link', { name: 'Dân số', exact: true }).first()).toContainText(formatInteger(overview.kpis.population ?? 0))
  await expect(main.getByRole('link', { name: 'Xã, phường' }).first()).toContainText(String(overview.kpis.communes))
})

test('a KPI card opens its analysis page', async ({ page, watch }) => {
  await page.goto('/dashboard')
  await page.locator('main').getByRole('link', { name: 'Điểm quan tâm' }).first().click()
  await expect(page).toHaveURL(/\/analytics\/poi$/)
})

test('the small map renders all communes and overlays follow the toggle', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/dashboard')
  await waitForMap(page)
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-communes-features', String(overview.kpis.communes))
  await page.getByRole('radio', { name: 'Điểm quan tâm' }).click()
  await expect(map).toHaveAttribute('data-pois-features', String(overview.kpis.pois))
  await page.getByRole('radio', { name: 'Doanh nghiệp' }).click()
  await expect(map).toHaveAttribute('data-companies-features', String(overview.kpis.companies))
  await expect(map).toHaveAttribute('data-pois-features', '0')
})

test('the ranking chart switches metric and shows a table', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/dashboard')
  const chart = page.getByRole('region', { name: 'Mười xã, phường dẫn đầu' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  await expect(chart.getByRole('row')).toHaveCount(11)
  await expect(chart.getByRole('cell', { name: overview.top_population[0].commune_name })).toBeVisible()
  await chart.getByRole('button', { name: 'Xem biểu đồ' }).click()
  await chart.getByRole('radio', { name: 'Mật độ' }).click()
  await expect(chart.getByRole('radio', { name: 'Mật độ' })).toHaveAttribute('aria-checked', 'true')
})

test('every insight links to a page that opens', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/dashboard')
  const links = page.getByRole('region', { name: 'Điểm nổi bật' }).getByRole('link', { name: 'Xem chi tiết' })
  await expect(links).toHaveCount(overview.insights.length)
  await links.first().click()
  await expect(page).toHaveURL(new RegExp(overview.insights[0].link.split('?')[0]))
})
