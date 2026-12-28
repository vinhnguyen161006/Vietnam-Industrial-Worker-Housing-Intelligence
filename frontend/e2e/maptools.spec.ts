import type { Page } from '@playwright/test'

import { API_BASE, expect, formatInteger, getJson, test, waitForMap } from './helpers'

const A = '10.95000,106.85000'
const B = '10.93000,107.24000'
const START = { lat: 10.95, lng: 106.85 }

const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Công cụ bản đồ' })
const panel = (page: Page, name: string) => page.getByRole('complementary', { name })
const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name)

async function clickCentre(page: Page, dx = 0, dy = 0) {
  const box = (await page.getByTestId('map').boundingBox())!
  await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
}

test('directions run on the map with two clicks and keep the commune closed', async ({ page, watch }) => {
  await page.goto('/map')
  await waitForMap(page)
  await toolbar(page).getByRole('button', { name: 'Chỉ đường' }).click()
  await expect(panel(page, 'Chỉ đường')).toBeVisible()
  await clickCentre(page, 0, 150)
  await expect.poll(() => param(page, 'a')).not.toBeNull()
  await page.waitForTimeout(400)
  await clickCentre(page, 60, 170)
  await expect.poll(() => param(page, 'b')).not.toBeNull()
  expect(param(page, 'commune')).toBeNull()
  await toolbar(page).getByRole('button', { name: 'Chỉ đường' }).click()
  await expect(panel(page, 'Chỉ đường')).toHaveCount(0)
  await clickCentre(page)
  await expect.poll(() => param(page, 'commune')).not.toBeNull()
})

test('a shared map link draws the route and the travel mode leaves the colours alone', async ({ page, request, watch }) => {
  const read = async (mode: string) =>
    (await (await request.post(`${API_BASE}/spatial/route`, { data: { start: START, end: { lat: 10.93, lng: 107.24 }, mode } })).json()) as { steps: unknown[] }
  const walk = await read('walk')
  await page.goto(`/map?mode=population&tool=route&a=${A}&b=${B}`)
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-route', /^[1-9]\d+/, { timeout: 15000 })
  await panel(page, 'Chỉ đường').getByRole('radio', { name: 'Đi bộ' }).click()
  await expect(panel(page, 'Chỉ đường').getByRole('listitem')).toHaveCount(walk.steps.length, { timeout: 15000 })
  expect(param(page, 'mode')).toBe('population')
  await expect(panel(page, 'Chỉ đường').getByRole('link', { name: 'Xuất báo cáo' })).toHaveAttribute('href', /mode=walk/)
})

test('the surroundings of a point match the API by radius and by time', async ({ page, request, watch }) => {
  const buffer = (await (await request.post(`${API_BASE}/spatial/buffer`, { data: { center: { point: START }, radius_km: 1 } })).json()) as { poi_total: number }
  const zone = (await (await request.post(`${API_BASE}/spatial/isochrone`, { data: { center: { point: START }, mode: 'walk' } })).json()) as { bands: { poi_total: number }[] }
  await page.goto(`/map?tool=reach&a=${A}&r=1`)
  const reach = panel(page, 'Quanh điểm này')
  const result = reach.getByRole('region', { name: 'Kết quả quanh điểm' })
  await expect(result).toContainText(formatInteger(buffer.poi_total), { timeout: 15000 })
  await expect(page.getByTestId('map')).toHaveAttribute('data-reach', 'true')
  await reach.getByRole('radio', { name: 'Theo thời gian' }).click()
  await reach.getByRole('radio', { name: 'Đi bộ' }).click()
  await reach.getByRole('button', { name: '15 phút' }).click()
  await expect(result).toContainText(formatInteger(zone.bands[2].poi_total), { timeout: 15000 })
})

test('a place outside the province is reported in the panel', async ({ page, watch }) => {
  watch.allowed.push(/422 .*\/spatial\/buffer/)
  await page.goto('/map?tool=reach&a=21.00000,105.80000')
  await expect(panel(page, 'Quanh điểm này').getByRole('alert')).toContainText('nằm ngoài Đồng Nai')
})

test('the details of a point start the tools', async ({ page, request, watch }) => {
  const found = await getJson<{ items: { id: string }[] }>(request, '/search?q=trường&types=poi')
  const poi = await getJson<{ latitude: number; longitude: number }>(request, `/pois/${found.items[0].id}`)
  const expected = `${poi.latitude.toFixed(5)},${poi.longitude.toFixed(5)}`
  await page.goto(`/map?poi=${found.items[0].id}`)
  await panel(page, 'Thông tin chi tiết').getByRole('button', { name: 'Chỉ đường đến đây' }).click()
  await expect(panel(page, 'Chỉ đường')).toBeVisible()
  expect(param(page, 'b')).toBe(expected)
  await page.goto(`/map?poi=${found.items[0].id}`)
  await panel(page, 'Thông tin chi tiết').getByRole('button', { name: 'Xem quanh đây' }).click()
  await expect(panel(page, 'Quanh điểm này')).toBeVisible()
  expect(param(page, 'a')).toBe(expected)
})

test('suggestions open from a commune and lead to its surroundings', async ({ page, request, watch }) => {
  const data = await getJson<{ sites: { point: { lat: number; lng: number } }[] }>(request, '/communes/26041/suggestions?group=grocery')
  await page.goto('/map?commune=26041')
  await panel(page, 'Thông tin chi tiết').getByRole('button', { name: 'Gợi ý địa điểm' }).click()
  const suggest = panel(page, 'Gợi ý địa điểm')
  await expect(suggest.getByRole('button', { name: /^Xem quanh gợi ý/ })).toHaveCount(data.sites.length, { timeout: 15000 })
  await suggest.getByRole('button', { name: 'Đóng gợi ý địa điểm' }).click()
  await expect(panel(page, 'Thông tin chi tiết')).toBeVisible()
  await panel(page, 'Thông tin chi tiết').getByRole('button', { name: 'Gợi ý địa điểm' }).click()
  await suggest.getByRole('button', { name: 'Xem quanh gợi ý 1' }).click()
  await expect(panel(page, 'Quanh điểm này')).toBeVisible()
  expect(param(page, 'a')).toBe(`${data.sites[0].point.lat.toFixed(5)},${data.sites[0].point.lng.toFixed(5)}`)
})

test('the market gap colours the communes by the chosen kind of place', async ({ page, watch }) => {
  await page.goto('/map')
  await waitForMap(page)
  const first = page.waitForRequest((request) => request.url().includes('/spatial/market-gap'))
  await page.getByRole('radio', { name: 'Khoảng trống thị trường' }).click()
  expect((await first).postDataJSON()).toMatchObject({ target_groups: ['grocery'] })
  await expect(page.getByRole('figure', { name: 'Chú giải' })).toContainText('Điểm khoảng trống')
  await expect(page.getByRole('figure', { name: 'Chú giải' })).toContainText('Không có dữ liệu')
  const second = page.waitForRequest((request) => request.url().includes('/spatial/market-gap'))
  await page.getByLabel('Loại điểm cần mở').selectOption('pharmacy')
  expect((await second).postDataJSON()).toMatchObject({ target_groups: ['pharmacy'] })
})
