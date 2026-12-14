import type { APIRequestContext } from '@playwright/test'

import { API_BASE, expect, expectHeading, test } from './helpers'

interface Scored {
  rank: number
  commune_code: string
  commune_name: string
  province_code: string
  score: number
}

async function score(request: APIRequestContext, body: object): Promise<Scored[]> {
  const response = await request.post(`${API_BASE}/score`, { data: body })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).items as Scored[]
}

const DEFAULT = { top_n: 20, scenario: { r: 0.6, T: 30, k: null, persons_per_unit: 2.5 } }

test('the top three cards match the API ranking', async ({ page, request, watch }) => {
  const items = await score(request, DEFAULT)
  await page.goto('/scoring')
  await expectHeading(page, 'Chấm điểm xã, phường')
  const cards = page.getByRole('region', { name: 'Xã nên ưu tiên' }).getByRole('button')
  await expect(cards).toHaveCount(3)
  for (let index = 0; index < 3; index += 1) {
    await expect(cards.nth(index)).toContainText(items[index].commune_name)
    await expect(cards.nth(index)).toContainText(String(Math.round(items[index].score)))
  }
  await expect(page.getByTestId('weight-total')).toHaveText('100%')
})

test('a preset reorders the ranking like the API', async ({ page, request, watch }) => {
  const weights = { allocated_gap: 20, access: 15, labour_pool: 10, rent: 35, competition: 10, confidence: 10 }
  const expected = await score(request, { ...DEFAULT, weights })
  await page.goto('/scoring')
  await page.getByRole('button', { name: 'Ưu tiên giá thuê' }).click()
  await expect(page.getByRole('button', { name: 'Ưu tiên giá thuê' })).toHaveAttribute('aria-pressed', 'true')
  const list = page.getByRole('region', { name: 'Xếp hạng' }).locator('li')
  await expect(list.first()).toContainText(expected[0].commune_name)
  await expect(page.getByTestId('weight-total')).toHaveText('100%')
})

test('the province filter keeps only that province', async ({ page, request, watch }) => {
  const expected = await score(request, { ...DEFAULT, province: '31' })
  await page.goto('/scoring')
  await page.getByRole('combobox', { name: 'Tỉnh, thành phố' }).selectOption('31')
  const list = page.getByRole('region', { name: 'Xếp hạng' }).locator('li')
  await expect(list.first()).toContainText(expected[0].commune_name)
  await expect(list).toHaveCount(expected.length)
  for (const text of await list.allInnerTexts()) expect(text).toContain('Hải Phòng')
})

test('opening a commune explains its score and links to the map', async ({ page, request, watch }) => {
  const items = await score(request, DEFAULT)
  await page.goto('/scoring')
  await page.getByRole('region', { name: 'Xã nên ưu tiên' }).getByRole('button').first().click()
  const detail = page.getByRole('region', { name: 'Chi tiết xã' })
  await expect(detail.getByRole('heading', { name: items[0].commune_name })).toBeVisible()
  await expect(detail.getByText(/^Điểm cao nhờ:/)).toBeVisible()
  await expect(detail.getByText(/Ổn định|Nhạy|chưa vào top/)).toBeVisible()
  await expect(detail.getByRole('link', { name: 'Xem trên bản đồ' })).toHaveAttribute(
    'href',
    `/?province=${items[0].province_code}&commune=${items[0].commune_code}&layer=score`,
  )
  await detail.getByRole('button', { name: 'Đóng' }).click()
  await expect(detail).toHaveCount(0)
})

test('the road factor is measured by default and a manual value overrides it', async ({ page, watch }) => {
  await page.goto('/scoring')
  await page.getByText('Giả định').click()
  const auto = page.getByLabel(/Tự động: đo độ quanh co/)
  await expect(auto).toBeChecked()
  const manual = page.waitForRequest((req) => req.url().endsWith('/score') && req.postDataJSON()?.scenario?.k === 1.3)
  await auto.uncheck()
  await manual
  await expect(page.getByLabel('Hệ số đường vòng')).toHaveValue('1.3')
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(auto).toBeChecked()
})

test('changing an assumption recomputes the scores and reset restores them', async ({ page, watch }) => {
  await page.goto('/scoring')
  await page.getByText('Giả định').click()
  const slider = page.getByLabel(/Tỷ lệ công nhân cần thuê nhà/)
  const recomputed = page.waitForRequest((req) => req.url().endsWith('/score') && req.postDataJSON()?.scenario?.r !== 0.6)
  await slider.fill('0.3')
  await recomputed
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(slider).toHaveValue('0.6')
})

test('a province outside the three localities can be scored', async ({ page, request, watch }) => {
  const expected = await score(request, { ...DEFAULT, province: '38' })
  await page.goto('/scoring')
  await page.getByRole('combobox', { name: 'Tỉnh, thành phố' }).selectOption('38')
  const list = page.getByRole('region', { name: 'Xếp hạng' }).locator('li')
  await expect(list.first()).toContainText(expected[0].commune_name)
  for (const text of await list.allInnerTexts()) expect(text).toContain('Thanh Hoá')
})
