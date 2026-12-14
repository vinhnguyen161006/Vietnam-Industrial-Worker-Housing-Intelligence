import { API_BASE, expect, formatInteger, fulfillJson, getJson, test } from './helpers'

interface Page<T> {
  items: T[]
  total: number
}

interface Province {
  province_code: string
  province_name: string
  population: number | null
}

test('the map canvas becomes ready', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
})

test('an invalid token shows a Vietnamese error panel', async ({ page, watch }) => {
  watch.allowed.push(/apis\.wemap\.asia/)
  await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, {}, 401))
  await page.goto('/')
  await expect(page.getByText('Không tải được bản đồ nền')).toBeVisible()
})

test('all 34 province polygons render', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-provinces-features', '34')
})

test('selecting a province marks it on the map', async ({ page, watch }) => {
  await page.goto('/')
  await page.getByLabel('Khu vực').selectOption('24')
  await expect(page.getByTestId('map')).toHaveAttribute('data-selected-provinces', '24')
})

test('a tooltip shows province names as text, not markup', async ({ page, watch }) => {
  const feature = {
    type: 'Feature',
    properties: {
      province_code: '99',
      province_name: 'A & <b>B</b>',
      province_name_en: 'A',
      unit_type: 'province',
      population: 1000,
      population_density: 10,
      label_point: { lat: 16, lng: 106 },
    },
    geometry: { type: 'Polygon', coordinates: [[[100, 10], [112, 10], [112, 22], [100, 22], [100, 10]]] },
  }
  await page.route('**/geojson/provinces*', (route) => fulfillJson(route, { type: 'FeatureCollection', features: [feature] }))
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-provinces-features', '1')
  await page.getByTestId('map').hover()
  const tooltip = page.locator('.mapboxgl-popup-content')
  await expect(tooltip).toContainText('A & <b>B</b>')
  await expect(tooltip.locator('b')).toHaveCount(0)
})

test('park and housing points render for a province', async ({ page, request, watch }) => {
  const parks = await getJson<{ features: unknown[] }>(request, '/geojson/parks?province=24')
  const housing = await getJson<{ features: unknown[] }>(request, '/geojson/housing?province=24')
  await page.goto('/?province=24')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-parks-features', String(parks.features.length))
  await expect(map).toHaveAttribute('data-housing-features', String(housing.features.length))
  await page.getByRole('checkbox', { name: 'Khu công nghiệp' }).click()
  await expect(map).toHaveAttribute('data-parks-features', '0')
})

test('the national panel shows the sum of province populations from the API', async ({ page, request, watch }) => {
  const provinces = await getJson<Page<Province>>(request, '/provinces?page_size=100')
  const total = provinces.items.reduce((sum, item) => sum + (item.population ?? 0), 0)
  await page.goto('/')
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByRole('heading', { name: 'Việt Nam' })).toBeVisible()
  await expect(panel.getByText(formatInteger(total), { exact: true })).toBeVisible()
})

test('choosing a locality opens its profile with the park count from the API', async ({ page, request, watch }) => {
  const parks = await getJson<Page<unknown>>(request, '/parks?province=24&page_size=500')
  await page.goto('/')
  await page.getByLabel('Khu vực').selectOption('24')
  await expect(page).toHaveURL(/province=24/)
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByRole('heading', { name: 'Bắc Ninh' })).toBeVisible()
  const parkStat = panel.locator('div', { has: page.getByText('Khu công nghiệp', { exact: true }) }).last()
  await expect(parkStat.locator('dd')).toHaveText(String(parks.total))
  await panel.getByRole('button', { name: 'Toàn quốc' }).click()
  await expect(page).not.toHaveURL(/province=/)
})

test('search without accents finds a commune and opens it on the map', async ({ page, request, watch }) => {
  const found = await getJson<Page<{ commune_code: string; commune_name: string; province_code: string }>>(
    request,
    '/communes?q=kinh%20bac&page_size=1',
  )
  const commune = found.items[0]
  await page.goto('/')
  const search = page.getByRole('combobox', { name: 'Tìm tỉnh, xã, phường' })
  await search.fill('kinh bac')
  await page.getByRole('option', { name: new RegExp(commune.commune_name) }).click()
  await expect(page).toHaveURL(new RegExp(`province=${commune.province_code}.*commune=${commune.commune_code}`))
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByRole('heading', { name: commune.commune_name })).toBeVisible()
})

test('search finds a province and the keyboard selects it', async ({ page, watch }) => {
  await page.goto('/')
  const search = page.getByRole('combobox', { name: 'Tìm tỉnh, xã, phường' })
  await search.fill('da nang')
  await expect(page.getByRole('option', { name: /Đà Nẵng/ }).first()).toBeVisible()
  await search.press('Enter')
  await expect(page).toHaveURL(/province=48/)
  await expect(page.getByRole('complementary', { name: 'Thông tin' }).getByRole('heading', { name: 'Đà Nẵng' })).toBeVisible()
})

test('search says so when nothing matches', async ({ page, watch }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Tìm tỉnh, xã, phường' }).fill('zzzz khong co')
  await expect(page.getByRole('listbox', { name: 'Kết quả tìm kiếm' })).toContainText('Không có kết quả.')
})

test('layer radios change the url and the legend', async ({ page, watch }) => {
  await page.goto('/?province=31')
  await page.getByRole('radio', { name: 'Thiếu hụt nhà ở' }).click()
  await expect(page).toHaveURL(/layer=gap/)
  await expect(page.getByRole('figure', { name: 'Chú giải' })).toContainText('Thiếu hụt nhà ở (người)')
  await page.getByRole('radio', { name: 'Mật độ dân số' }).click()
  await expect(page).not.toHaveURL(/layer=/)
})

test('commune layers ask for a province and list the largest gaps at national level', async ({ page, request, watch }) => {
  const summary = await (await request.get(`${API_BASE}/demand/provinces`)).json()
  const largest = [...summary.items].sort((a: { total_gap: number }, b: { total_gap: number }) => b.total_gap - a.total_gap)[0]
  await page.goto('/?layer=score')
  await expect(page.getByText('Chọn một tỉnh, thành phố để xem lớp này.')).toBeVisible()
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByText('Thiếu chỗ ở nhiều nhất')).toBeVisible()
  await panel.getByRole('button', { name: new RegExp(largest.province_name) }).first().click()
  await expect(page).toHaveURL(new RegExp(`province=${largest.province_code}`))
})

test('a highlighted commune opens its score explanation and can be closed', async ({ page, request, watch }) => {
  const response = await request.post('http://localhost:8010/api/v1/score', { data: { top_n: 1, province: '24' } })
  const top = (await response.json()).items[0]
  await page.goto('/?province=24&layer=score')
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await panel.getByRole('button', { name: new RegExp(top.commune_name) }).first().click()
  await expect(page).toHaveURL(new RegExp(`commune=${top.commune_code}`))
  await expect(panel.getByRole('heading', { name: top.commune_name })).toBeVisible()
  await expect(panel.getByText('Vì sao có điểm này')).toBeVisible()
  await expect(panel.getByText(`${Math.round(top.score)} · hạng ${top.rank}/`)).toBeVisible()
  await panel.getByRole('button', { name: 'Bắc Ninh' }).click()
  await expect(page).not.toHaveURL(/commune=/)
})

test('overlay checkboxes toggle in the url', async ({ page, watch }) => {
  await page.goto('/?province=75')
  await page.getByRole('checkbox', { name: 'Nhà ở công nhân' }).click()
  await expect(page).toHaveURL(/overlays=parks/)
  await page.getByRole('checkbox', { name: 'Khu công nghiệp' }).click()
  await expect(page).toHaveURL(/overlays=none/)
  await page.getByRole('checkbox', { name: 'Khu công nghiệp' }).click()
  await expect(page).toHaveURL(/overlays=parks/)
})

test('the layer panel collapses and expands', async ({ page, watch }) => {
  await page.goto('/')
  const toggle = page.getByRole('region', { name: 'Lớp bản đồ' }).getByRole('button', { name: /Mật độ dân số/ })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('radio', { name: 'Dân số', exact: true })).toHaveCount(0)
})

test('switching province drops the previous province communes while the new ones load', async ({ page, watch }) => {
  await page.route('**/geojson/communes?province=31*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await route.continue()
  })
  await page.goto('/?province=24')
  await expect(page.getByRole('complementary', { name: 'Thông tin' }).getByRole('heading', { name: 'Bắc Ninh' })).toBeVisible()
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-communes-features', /^[1-9]\d*$/)
  const withCommunes = Number(await map.getAttribute('data-communes-features'))
  await page.getByLabel('Khu vực').selectOption('31')
  await expect(page).toHaveURL(/province=31/)
  await expect(map).toHaveAttribute('data-communes-features', '0')
  await expect(map).toHaveAttribute('data-communes-features', /^[1-9]\d*$/)
  expect(Number(await map.getAttribute('data-communes-features'))).not.toBe(withCommunes)
})

test('the score layer works for a province outside the three localities', async ({ page, watch }) => {
  await page.goto('/?province=38&layer=score')
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByRole('heading', { name: 'Thanh Hoá' })).toBeVisible()
  await expect(page.getByText('Điểm đầu tư (0–100)')).toBeVisible()
  await expect(panel.getByText('Điểm đầu tư cao nhất')).toBeVisible()
  await expect(page.getByText('Chọn một tỉnh, thành phố để xem lớp này.')).toHaveCount(0)
})

test('the commune route button draws the road to the nearest park', async ({ page, watch }) => {
  const nearest = {
    commune_code: '04123',
    commune_name: 'Chiềng Mung',
    park_code: '14-01',
    park_name: 'Mai Sơn',
    straight_m: 5000,
    commune: { lat: 21.27, lng: 104.04 },
    park: { lat: 21.28, lng: 104.1 },
  }
  await page.route('**/communes/04123/nearest-park', (route) => fulfillJson(route, nearest))
  await page.route('**/apis.wemap.asia/v2/route-api/route**', (route) =>
    fulfillJson(route, {
      paths: [{ distance: 7000, time: 600000, points: { type: 'LineString', coordinates: [[104.04, 21.27], [104.1, 21.28]] } }],
    }),
  )
  await page.goto('/?province=24&commune=04123')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
  await page.getByRole('button', { name: 'Xem đường đến KCN gần nhất' }).click()
  await expect(page.getByTestId('map')).toHaveAttribute('data-route-features', '1')
  await expect(page.getByText(/≈7 km đường bộ/)).toBeVisible()
})

test('a place search with no local match falls back to WeMap geocoding', async ({ page, watch }) => {
  await page.route('**/apis.wemap.asia/geocode-1/search**', (route) =>
    fulfillJson(route, {
      features: [{ geometry: { type: 'Point', coordinates: [106.07, 21.18] }, properties: { label: 'PNJ Vincom Bắc Ninh', name: 'PNJ Vincom Bắc Ninh' } }],
    }),
  )
  await page.goto('/')
  await page.getByPlaceholder('Tìm tỉnh, xã, phường').fill('Vincom Bắc Ninh')
  await page.getByRole('option', { name: /PNJ Vincom Bắc Ninh/ }).click()
  await expect(page.locator('.mapboxgl-marker')).toHaveCount(1)
})
