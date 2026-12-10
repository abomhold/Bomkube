// docs/demo.md: the local game in a real browser.
import { expect, type Page, test } from '@playwright/test'

const WIDE = { width: 1440, height: 900 }
const turnPill = (page: Page) => page.getByTestId('turn-pill')
const rackTiles = (page: Page) =>
  page
    .getByRole('region', { name: 'Your rack' })
    .getByRole('button', { name: /^((blue|orange|red|black) \d+|joker)$/i })

/** Draws (confirming if asked) once it is this person's turn. */
async function draw(page: Page) {
  await expect(turnPill(page)).toContainText('Your turn', { timeout: 15_000 })
  await page.getByRole('button', { name: 'Draw & pass' }).click()
  await page.getByRole('button', { name: 'Confirm draw and pass' }).click()
}

test('AC-DEMO-15: a game against bots: start, draw, bots answer, leave, reload, continue', async ({ page }) => {
  await page.setViewportSize(WIDE)
  await page.goto('play.html')
  await expect(page.getByRole('heading', { name: 'Play a game' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue game' })).toHaveCount(0)
  await page.getByLabel('Your name').fill('Alex')
  await page.getByRole('button', { name: 'Start game' }).click()

  await expect(page.getByRole('region', { name: 'Table' })).toBeVisible()
  await expect(turnPill(page)).toContainText('Your turn', { timeout: 15_000 })
  await expect(rackTiles(page)).toHaveCount(14)
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeVisible()

  await draw(page)
  await expect(turnPill(page)).not.toContainText('Your turn')
  await expect(turnPill(page)).toContainText('Your turn', { timeout: 15_000 })
  await expect(rackTiles(page)).toHaveCount(15)

  await page.getByRole('button', { name: 'Leave game' }).click()
  await expect(page.getByRole('heading', { name: 'Play a game' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Continue game' }).click()
  await expect(turnPill(page)).toContainText('Your turn')
  await expect(rackTiles(page)).toHaveCount(15)
})

test('AC-DEMO-16: two people: the hand-over shows before any rack and again after a draw', async ({ page }) => {
  await page.setViewportSize(WIDE)
  await page.goto('play.html#play')
  await page.getByLabel('Your name').fill('Alex')
  // Two seats, both people.
  await page.getByRole('button', { name: 'Remove player 4' }).click()
  await page.getByRole('button', { name: 'Remove player 3' }).click()
  await page.getByLabel('Player 2 name').fill('Maya')
  await page.getByRole('button', { name: /Player 2 is a bot/ }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  const pass = page.getByRole('heading', { name: /Pass the device to (Alex|Maya)/ })
  await expect(pass).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your rack' })).toHaveCount(0)
  const first = (await pass.textContent())!.includes('Alex') ? 'Alex' : 'Maya'
  const second = first === 'Alex' ? 'Maya' : 'Alex'
  await page.getByRole('button', { name: `I'm ${first}: show my tiles` }).click()
  await expect(rackTiles(page)).toHaveCount(14)

  await draw(page)
  await expect(page.getByRole('heading', { name: `Pass the device to ${second}` })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your rack' })).toHaveCount(0)
  await page.getByRole('button', { name: `I'm ${second}: show my tiles` }).click()
  await expect(rackTiles(page)).toHaveCount(14)
  await expect(turnPill(page)).toContainText('Your turn')
})
