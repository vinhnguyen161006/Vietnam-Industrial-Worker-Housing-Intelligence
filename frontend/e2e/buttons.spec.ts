import { expect, test } from './helpers'

const PAGES = ['/', '/?province=24&layer=score', '/analytics', '/scoring']
const SWEEP_LIMIT = 8

for (const path of PAGES) {
  test(`buttons on ${path} are named and the first ${SWEEP_LIMIT} work without errors`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    await page.waitForLoadState('networkidle')
    const buttons = page.locator('main button:visible:enabled')
    const count = await buttons.count()
    expect(count).toBeGreaterThan(0)
    for (let index = 0; index < count; index += 1) {
      const name = (await buttons.nth(index).innerText()).trim() || (await buttons.nth(index).getAttribute('aria-label')) || ''
      expect(name.length, `button ${index} on ${path} has no accessible name`).toBeGreaterThan(0)
    }
    for (let index = 0; index < Math.min(count, SWEEP_LIMIT); index += 1) {
      const button = page.locator('main button:visible:enabled').nth(index)
      if ((await button.count()) === 0) break
      await button.click()
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    }
  })
}
