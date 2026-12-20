import { expect, test } from './helpers'

const PAGES = ['/', '/?layer=population', '/analytics', '/scoring']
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
      const name = (await buttons.nth(index).innerText()).trim() || (await buttons.nth(index).getAttribute('aria-label')) || (await buttons.nth(index).getAttribute('title')) || ''
      expect(name.length, `button ${index} on ${path} has no accessible name`).toBeGreaterThan(0)
    }
    for (let index = 0; index < Math.min(count, SWEEP_LIMIT); index += 1) {
      await page.waitForLoadState('networkidle')
      if (index >= (await buttons.count())) break
      try {
        await buttons.nth(index).click({ timeout: 5000 })
      } catch (error) {
        await page.waitForLoadState('networkidle')
        if (index >= (await buttons.count())) break
        throw error
      }
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    }
  })
}
