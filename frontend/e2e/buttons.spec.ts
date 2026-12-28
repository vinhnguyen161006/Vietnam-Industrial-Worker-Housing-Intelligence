import { expect, test } from './helpers'

const PAGES = ['/dashboard', '/map', '/analytics/population', '/analytics/poi', '/analytics/business', '/compare', '/map?tool=gap', '/map?tool=sites&a=10.95000,106.85000', '/data-sources', '/extension/housing', '/extension/scoring']
const SWEEP_LIMIT = 6

for (const path of PAGES) {
  test(`buttons on ${path} are named and the first ${SWEEP_LIMIT} work without errors`, async ({ page, watch }) => {
    watch.allowed.push(/\/api\/v1\/.*(422|404)/)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    await page.waitForLoadState('networkidle')
    const buttons = page.locator('main button:visible:enabled')
    const count = await buttons.count()
    for (let index = 0; index < count; index += 1) {
      const name = (await buttons.nth(index).innerText()).trim() || (await buttons.nth(index).getAttribute('aria-label')) || (await buttons.nth(index).getAttribute('title')) || ''
      expect(name.length, `button ${index} on ${path} has no accessible name`).toBeGreaterThan(0)
    }
    page.on('dialog', (dialog) => void dialog.dismiss())
    for (let index = 0; index < Math.min(count, SWEEP_LIMIT); index += 1) {
      await page.waitForLoadState('networkidle')
      if (index >= (await buttons.count())) break
      const url = page.url()
      await buttons.nth(index).click({ timeout: 5000 })
      await expect(page.getByRole('heading', { level: 1 }).or(page.getByText('Trang này không tồn tại.'))).toBeAttached()
      if (page.url() !== url) await page.goto(path)
    }
  })
}
