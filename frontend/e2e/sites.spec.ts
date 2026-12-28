import type { Page } from '@playwright/test'

import { API_BASE, expect, formatInteger, openDrawer, test, waitForMap } from './helpers'

interface Buffer {
  poi_total: number
  company_total: number
}

const A = '10.95000,106.85000'
const B = '10.93000,107.24000'
const survey = (page: Page) => page.getByRole('complementary', { name: 'Khảo sát thực địa' })
const VIEW = `/map?tool=sites&a=${A}&b=${B}`

test('a shared link compares two sites with the API figures', async ({ page, request, watch }) => {
  const read = async (site: string, radius: number) => {
    const [lat, lng] = site.split(',').map(Number)
    return (await (await request.post(`${API_BASE}/spatial/buffer`, { data: { center: { point: { lat, lng } }, radius_km: radius } })).json()) as Buffer
  }
  await page.goto(`${VIEW}&r=1`)
  await openDrawer(page)
  const pois = page.getByRole('row', { name: /^Điểm quan tâm/ })
  const [a, b] = [await read(A, 1), await read(B, 1)]
  await expect(page.getByRole('region', { name: 'So sánh trong bán kính 1 km' })).toBeVisible()
  await expect(pois.getByRole('cell').nth(1)).toHaveText(formatInteger(a.poi_total))
  await expect(pois.getByRole('cell').nth(2)).toHaveText(formatInteger(b.poi_total))
  await page.getByRole('button', { name: '5 km', exact: true }).click()
  await expect(page).toHaveURL(/r=5/)
  const [a5, b5] = [await read(A, 5), await read(B, 5)]
  await expect(pois.getByRole('cell').nth(1)).toHaveText(formatInteger(a5.poi_total))
  await expect(pois.getByRole('cell').nth(2)).toHaveText(formatInteger(b5.poi_total))
  const map = page.getByTestId('map').first()
  await expect(map).toHaveAttribute('data-site-a', 'true')
  await expect(map).toHaveAttribute('data-site-b', 'true')
})

test('a bad and an outside coordinate report errors on their own site', async ({ page, watch }) => {
  watch.allowed.push(/422 .*\/spatial\/buffer/)
  await page.goto(`/map?tool=sites&a=abc&b=21.00000,105.80000`)
  await waitForMap(page)
  await expect(page.getByRole('region', { name: 'Vị trí A', exact: true }).getByRole('alert')).toContainText('không hợp lệ')
  await expect(page.getByRole('region', { name: 'Vị trí B', exact: true }).getByRole('alert')).toContainText('nằm ngoài Đồng Nai')
})

test('a click on the map places site A and moves on to site B', async ({ page, watch }) => {
  await page.goto('/map?tool=sites')
  await waitForMap(page)
  const box = (await page.getByTestId('map').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page).toHaveURL(/a=/)
  await expect(page.getByRole('button', { name: 'Đặt vị trí B' })).toHaveAttribute('aria-pressed', 'true')
})

test('the checklist is kept per site and survives a reload', async ({ page, watch }) => {
  await page.goto(`/map?tool=checklist&a=${A}&b=${B}`)
  await waitForMap(page)
  await survey(page).getByRole('checkbox').first().check()
  await page.getByLabel('Ghi chú').fill('Đường hẹp')
  await expect(survey(page).getByRole('status')).toContainText('1/20')
  await page.reload()
  await expect(survey(page).getByRole('checkbox').first()).toBeChecked()
  await expect(page.getByLabel('Ghi chú')).toHaveValue('Đường hẹp')
  await page.getByRole('button', { name: /^Vị trí B/ }).click()
  await expect(survey(page).getByRole('status')).toContainText('0/20')
  await page.getByRole('button', { name: /^Vị trí A/ }).click()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Xóa hết' }).click()
  await expect(survey(page).getByRole('status')).toContainText('1/20')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Xóa hết' }).click()
  await expect(survey(page).getByRole('status')).toContainText('0/20')
})

test('the checklist still works when the browser blocks storage', async ({ page, watch }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/map?tool=checklist')
  await waitForMap(page)
  await survey(page).getByRole('checkbox').first().check()
  await expect(survey(page).getByRole('status')).toContainText('1/20')
  await expect(page.getByText(/đang chặn lưu trữ/)).toBeVisible()
})

interface Isochrone {
  bands: { minutes: number; poi_total: number }[]
}

test('the travel zones match the API and follow the mode', async ({ page, request, watch }) => {
  const read = async (mode: string) =>
    (await (await request.post(`${API_BASE}/spatial/isochrone`, { data: { center: { point: { lat: 10.95, lng: 106.85 } }, mode } })).json()) as Isochrone
  await page.goto(`/map?tool=reach&by=time&a=${A}&travel=walk`)
  await waitForMap(page)
  const walk = await read('walk')
  await openDrawer(page)
  await expect(page.getByRole('region', { name: 'Trong tầm đi bộ' }).getByRole('row', { name: /^15 phút/ })).toContainText(formatInteger(walk.bands[2].poi_total))
  await page.getByRole('radio', { name: 'Xe máy' }).click()
  const motorbike = await read('motorbike')
  await expect(page.getByRole('region', { name: 'Trong tầm đi xe máy' }).getByRole('row', { name: /^5 phút/ })).toContainText(formatInteger(motorbike.bands[0].poi_total))
  await expect(page.getByTestId('map').first()).toHaveAttribute('data-isochrone-15', 'true')
})

test('two sites can be compared by travel time', async ({ page, watch }) => {
  await page.goto(VIEW)
  await waitForMap(page)
  await page.getByRole('radio', { name: 'Theo thời gian' }).click()
  await page.getByRole('button', { name: '5 phút', exact: true }).click()
  await openDrawer(page)
  await expect(page.getByRole('region', { name: 'So sánh trong 5 phút đi xe máy' })).toBeVisible()
  await expect(page).toHaveURL(/by=time/)
})

test('a grid cell becomes site A', async ({ page, watch }) => {
  await page.goto('/map?tool=grid')
  await waitForMap(page)
  const map = page.getByTestId('map').first()
  await expect(map).toHaveAttribute('data-grid-features', /^[1-9]/, { timeout: 20000 })
  await page.getByRole('radio', { name: 'Điểm khoảng trống' }).click()
  await expect(page.getByRole('complementary', { name: 'Lưới 250 m' }).getByRole('figure', { name: 'Chú giải' })).toContainText('Điểm khoảng trống')
  await page.waitForTimeout(700)
  const box = (await map.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByRole('status').filter({ hasText: 'Dùng ô này làm vị trí A' })).toBeVisible()
  await openDrawer(page)
  await page.getByRole('button', { name: 'Dùng ô hạng 1 làm vị trí A' }).click()
  await expect(page).toHaveURL(/tool=sites/)
  await openDrawer(page)
  await expect(page.getByRole('region', { name: 'So sánh trong bán kính 3 km' })).toBeVisible()
})
