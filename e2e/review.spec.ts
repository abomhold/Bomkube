// Bugs found in review of PR 2; each test failed before its fix.
import { expect, test } from '@playwright/test'

const LANDSCAPE = { width: 844, height: 390 }

test('kit: whole-screen game previews are landscape, not the rotate prompt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('play.html#kit')
  const frame = page.frameLocator('iframe[title="Your turn, 4 players (the mockup)"]')
  await page.locator('#games').scrollIntoViewIfNeeded()
  await expect(frame.getByRole('region', { name: 'Table' })).toBeVisible()
  await expect(frame.getByTestId('rotate-prompt')).toHaveCount(0)
})

test('chat scrolls to the newest message', async ({ page }) => {
  await page.setViewportSize(LANDSCAPE)
  await page.goto('play.html#game/mockup')
  await page.locator('main header').getByRole('button', { name: /^Chat/ }).click()
  const box = page.getByRole('textbox', { name: 'Chat message' })
  for (let i = 1; i <= 12; i++) {
    await box.fill(`message ${i}`)
    await box.press('Enter')
  }
  await expect(page.getByText('message 12', { exact: true })).toBeInViewport()
})

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: LANDSCAPE })

  // A finger swipe that starts on a tile must scroll the table (docs/ui.md, "Interaction").
  test('swiping on a tile scrolls a full table', async ({ page }) => {
    await page.goto('play.html#game/ten')
    const scroller = page.getByTestId('table-scroll')
    const table = page.getByRole('region', { name: 'Table' })
    const tile = table.getByRole('button').nth(10)
    const box = (await tile.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const x = box.x + box.width / 2
    let y = box.y + box.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 0; i < 8; i++) {
      y -= 12
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(20)
  })

  test('press-and-hold on a rack tile drags it to the table', async ({ page }) => {
    await page.goto('play.html#game/mockup')
    const tile = page.getByRole('region', { name: 'Your rack' }).getByRole('button', { name: 'blue 11', exact: true })
    const from = (await tile.boundingBox())!
    const to = (await page.getByRole('button', { name: 'blue 10', exact: true }).boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    let x = from.x + from.width / 2
    let y = from.y + from.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await page.waitForTimeout(350) // hold
    const tx = to.x + to.width - 3
    const ty = to.y + to.height / 2
    for (let i = 1; i <= 12; i++) {
      x += (tx - x) / (13 - i)
      y += (ty - y) / (13 - i)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByRole('group', { name: 'Set 6: 38' })).toBeVisible()
  })
})
