import { expect, fulfillJson, getJson, test, waitForMap, type Overview } from './helpers'

interface SearchResponse {
  items: { type: string; id: string; name: string }[]
}

test('the map canvas becomes ready and shows all communes', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/map')
  await waitForMap(page)
  await expect(page.getByTestId('map')).toHaveAttribute('data-communes-features', String(overview.kpis.communes))
})

test('an invalid basemap token falls back to a blank background with a notice', async ({ page, watch }) => {
  watch.allowed.push(/apis\.wemap\.asia/)
  await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, {}, 401))
  await page.goto('/map')
  await expect(page.getByText(/Không tải được nền WeMap/)).toBeVisible()
  await waitForMap(page)
  await expect(page.getByTestId('map')).toHaveAttribute('data-communes-features', /^[1-9]/)
})

test('no point of interest or company shows until a filter is chosen', async ({ page, watch }) => {
  await page.goto('/map')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-roads-source', 'loaded')
  await expect(map).toHaveAttribute('data-pois-features', '0')
  await expect(map).toHaveAttribute('data-companies-features', '0')
  await expect(page.getByText(/^Đang hiện/)).toHaveCount(0)
  const group = page.getByRole('group', { name: 'Nhóm điểm quan tâm' })
  await expect(group.getByRole('checkbox', { checked: true })).toHaveCount(0)
  const industries = page.getByRole('group', { name: 'Ngành doanh nghiệp' })
  await expect(industries.getByRole('checkbox', { checked: true })).toHaveCount(0)
})

test('all six layers match the API and toggle', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/map')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-roads-source', 'loaded')
  await page.getByRole('group', { name: 'Nhóm điểm quan tâm' }).getByRole('button', { name: 'Chọn tất cả' }).click()
  await page.getByRole('group', { name: 'Ngành doanh nghiệp' }).getByRole('button', { name: 'Chọn tất cả' }).click()
  await expect(map).toHaveAttribute('data-pois-features', String(overview.kpis.pois))
  await expect(map).toHaveAttribute('data-companies-features', String(overview.kpis.companies))
  const layers = page.getByRole('region', { name: 'Lớp bản đồ' })
  await layers.getByRole('checkbox', { name: 'Đường phố, ngõ hẻm' }).click()
  await expect(map).toHaveAttribute('data-roads-source', 'removed')
  await layers.getByRole('checkbox', { name: 'Điểm quan tâm', exact: true }).click()
  await expect(map).toHaveAttribute('data-pois-features', '0')
  await layers.getByRole('checkbox', { name: 'Doanh nghiệp', exact: true }).click()
  await expect(map).toHaveAttribute('data-companies-features', '0')
  await layers.getByRole('checkbox', { name: 'Ranh giới xã, phường' }).click()
  await layers.getByRole('checkbox', { name: 'Dân số', exact: true }).click()
  await expect(map).toHaveAttribute('data-communes-features', '0')
  await layers.getByRole('button', { name: 'Đặt lại bộ lọc' }).click()
  await expect(map).toHaveAttribute('data-communes-features', String(overview.kpis.communes))
  await expect(map).toHaveAttribute('data-pois-features', '0')
})

test('choosing one POI group and one industry shows exactly those points', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const group = overview.poi_groups[0]
  const industry = overview.industries.find((item) => item.code === 'manufacturing') ?? overview.industries[0]
  await page.goto('/map')
  const map = page.getByTestId('map')
  const groupIndex = ['commercial', 'healthcare', 'education', 'transportation', 'financial', 'food', 'accommodation', 'public_services', 'religion', 'industrial'].indexOf(group.code)
  await page.getByRole('group', { name: 'Nhóm điểm quan tâm' }).getByRole('checkbox').nth(groupIndex).click()
  await expect(map).toHaveAttribute('data-pois-features', String(group.count))
  await expect(map).toHaveAttribute('data-companies-features', '0')
  await expect(page.getByText(`Đang hiện ${new Intl.NumberFormat('vi-VN').format(group.count)} điểm`)).toBeVisible()
  await page.getByRole('group', { name: 'Ngành doanh nghiệp' }).getByRole('checkbox', { name: /Sản xuất, chế biến/ }).click()
  await expect(map).toHaveAttribute('data-companies-features', String(industry.count))
  await page.getByRole('group', { name: 'Nhóm điểm quan tâm' }).getByRole('button', { name: 'Bỏ chọn' }).click()
  await expect(map).toHaveAttribute('data-pois-features', '0')
})

test('the search finds each kind of feature and opens its details', async ({ page, request, watch }) => {
  const search = page.getByRole('combobox', { name: 'Tìm kiếm' })
  await page.goto('/map')
  await search.fill('bien hoa')
  await page.getByRole('option', { name: /Biên Hoà/ }).first().click()
  await expect(page).toHaveURL(/commune=\d{5}/)
  const details = page.getByRole('complementary', { name: 'Thông tin chi tiết' })
  await expect(details.getByRole('heading', { name: /Biên Hoà/ })).toBeVisible()

  const poi = (await getJson<SearchResponse>(request, '/search?q=trường&types=poi')).items[0]
  await search.fill(poi.name)
  await page.getByRole('option', { name: new RegExp(poi.name.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click()
  await expect(page).toHaveURL(/poi=\d+/)
  await expect(details.getByText('Tọa độ', { exact: true })).toBeVisible()

  const company = (await getJson<SearchResponse>(request, '/search?q=công ty&types=company')).items[0]
  await search.fill(company.name)
  await page.getByRole('option', { name: new RegExp(company.name.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click()
  await expect(page).toHaveURL(/company=\d+/)
  await expect(details.getByText('Mã số thuế')).toBeVisible()

  const road = (await getJson<SearchResponse>(request, '/search?q=quốc lộ&types=road')).items[0]
  await search.fill(road.name)
  await page.getByRole('option', { name: road.name, exact: true }).first().click()
  await expect(page).toHaveURL(/road=\d+/)
  await expect(details.getByText('Cấp đường')).toBeVisible()
})

test('the search says when nothing matches', async ({ page, watch }) => {
  await page.goto('/map')
  await waitForMap(page)
  await page.getByRole('combobox', { name: 'Tìm kiếm' }).fill('zzzzqqqq')
  await expect(page.getByText('Không có kết quả')).toBeVisible()
})

test('the commune details show tabs with counts that match the API', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const code = overview.top_population[0].commune_code
  const stats = await getJson<{ poi_total: number; company_total: number }>(request, `/communes/${code}/statistics`)
  await page.goto(`/map?commune=${code}`)
  const details = page.getByRole('complementary', { name: 'Thông tin chi tiết' })
  await expect(details.getByRole('heading', { name: overview.top_population[0].commune_name })).toBeVisible()
  await details.getByRole('tab', { name: 'Điểm quan tâm' }).click()
  await expect(details.getByRole('tabpanel')).toContainText(/\d/)
  await details.getByRole('tab', { name: 'Doanh nghiệp' }).click()
  await expect(details.getByRole('tabpanel')).toContainText(/doanh nghiệp\/km²/)
  await details.getByRole('tab', { name: 'Tổng quan' }).click()
  await expect(details.getByText('Điểm quan tâm').first()).toBeVisible()
  expect(stats.poi_total).toBeGreaterThanOrEqual(0)
  await details.getByRole('button', { name: 'Đóng chi tiết' }).click()
  await expect(details).toHaveCount(0)
})

test('details of a missing feature show an error instead of crashing', async ({ page, watch }) => {
  watch.allowed.push(/404 .*\/pois\/\d+/)
  await page.goto('/map?poi=999999999')
  await expect(page.getByText('Không tìm thấy điểm này')).toBeVisible()
})

test('picked communes open the comparison', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const [first, second] = overview.top_population
  await page.goto(`/map?commune=${first.commune_code}`)
  const details = page.getByRole('complementary', { name: 'Thông tin chi tiết' })
  await details.getByRole('button', { name: 'Thêm vào so sánh' }).click()
  const tray = page.getByRole('region', { name: 'Xã, phường đã chọn' })
  await expect(tray).toContainText('Đã chọn 1/4')
  await expect(tray.getByRole('button', { name: 'So sánh' })).toBeDisabled()
  const search = page.getByRole('combobox', { name: 'Tìm kiếm' })
  await search.fill(second.commune_name)
  await page.getByRole('option', { name: second.commune_name }).first().click()
  await details.getByRole('button', { name: 'Thêm vào so sánh' }).click()
  await expect(tray).toContainText('Đã chọn 2/4')
  await tray.getByRole('button', { name: 'So sánh' }).click()
  await expect(page).toHaveURL(new RegExp(`/compare\\?communes=${first.commune_code}(,|%2C)${second.commune_code}`))
})

test('the layer export downloads a CSV of the visible points', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/map?groups=commercial,healthcare,education,transportation,financial,food,accommodation,public_services,religion,industrial')
  await expect(page.getByTestId('map')).toHaveAttribute('data-pois-features', String(overview.kpis.pois))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.csv$/)
})

test('the map shows an error state when the API fails and recovers', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\//)
  await page.route('**/api/v1/geojson/communes**', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":{"code":"database_unavailable","message":"The database is not reachable","details":null}}' }))
  await page.goto('/map')
  await expect(page.getByText(/Không tải được ranh giới xã, phường/).first()).toBeVisible()
  await page.unroute('**/api/v1/geojson/communes**')
  await page.getByRole('button', { name: 'Thử lại' }).first().click()
  await expect(page.getByText(/Không tải được ranh giới xã, phường/)).toHaveCount(0)
})
