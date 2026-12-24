// docs/ui.md, "Sorted rack and scroll hints", and docs/demo.md AC-DEMO-17: what a local game leaves out.
import { expect, type Locator, type Page, test } from '@playwright/test'
import { newGame, playMove } from '../src/local/game'
import { encodeSave } from '../src/local/save'

const SIZES = [
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'wide', width: 1440, height: 900 },
]
const rackNames = (page: Page) =>
  page
    .getByTestId('rack-scroll')
    .getByRole('button')
    .evaluateAll((tiles) => tiles.map((t) => t.getAttribute('aria-label') ?? ''))
const value = (name: string) => (/joker/i.test(name) ? 99 : Number(name.split(' ')[1]))
const isSorted = (names: string[]) => names.every((n, i) => i === 0 || value(names[i - 1]!) <= value(n))

async function startLocal(page: Page) {
  await page.goto('play.html')
  await page.getByLabel('Your name').fill('Alex')
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByTestId('turn-pill')).toContainText('Your turn', { timeout: 15_000 })
}

/** Opens a saved local game that has ended: two people who only draw, until the pool runs out. */
async function finishedLocalGame(page: Page) {
  const seats = ['Alex', 'Maya'].map((name) => ({ name, bot: false }))
  let next = newGame({ seats, openingPoints: 30 }, new Uint8Array(16))
  while (next.ok && !next.game.state.result) next = playMove(next.game, { type: 'draw' })
  if (!next.ok) throw new Error(next.reason)
  await page.evaluate((save) => localStorage.setItem('tiles.local.game', save), encodeSave(next.game))
  await page.goto('play.html#play/game')
  await page.reload()
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.beforeEach(({ page }) => page.setViewportSize(size))

    test('AC-UI-13, AC-UI-14: a dealt rack is sorted, and stays sorted after a draw', async ({ page }) => {
      await startLocal(page)
      expect(isSorted(await rackNames(page))).toBe(true)
      await page.getByRole('button', { name: 'Draw & pass' }).click()
      await page.getByRole('button', { name: 'Confirm draw and pass' }).click()
      await expect(page.getByTestId('rack-scroll').getByRole('button')).toHaveCount(15)
      expect(isSorted(await rackNames(page))).toBe(true)
    })

    test('AC-UI-15: a tile dragged within the rack stays where it was put', async ({ page }) => {
      await page.goto('play.html#game/mockup')
      const tile = (name: string) => page.getByTestId('rack-scroll').getByRole('button', { name, exact: true })
      const from = (await tile('blue 11').boundingBox())!
      const to = (await tile('black 1').boundingBox())!
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(to.x + 4, to.y + to.height / 2, { steps: 12 })
      await page.mouse.up()
      await expect.poll(async () => (await rackNames(page))[0]).toBe('blue 11')
      // dnd-kit swallows clicks for 50 ms after a drop (so the drop itself isn't a click). No person is that fast; CI is.
      await page.waitForTimeout(100)
      await page.getByRole('button', { name: 'Sort by number' }).click()
      await expect.poll(async () => isSorted(await rackNames(page))).toBe(true)
    })

    test('AC-DEMO-17: a local game has no chat, room code or connection chip', async ({ page }) => {
      await startLocal(page)
      await expect(page.getByRole('button', { name: /^Room / })).toHaveCount(0)
      await expect(page.getByRole('button', { name: /^Chat/ })).toHaveCount(0)
      await expect(page.getByRole('tab', { name: 'chat' })).toHaveCount(0)
      await expect(page.getByRole('textbox', { name: 'Chat message' })).toHaveCount(0)
      const historyButton = page.locator('main header').getByRole('button', { name: 'History' })
      if (size.name !== 'wide') await historyButton.click()
      await expect(page.getByRole('table', { name: 'History' })).toBeAttached()
    })
  })
}

test('AC-DEMO-17: the result of a local game shows no room code', async ({ page }) => {
  await page.goto('play.html#game/over')
  await expect(page.getByText(/^Room/)).toBeVisible() // a room game does
  await finishedLocalGame(page)
  await expect(page.getByRole('heading', { name: /wins?$/ })).toBeVisible()
  await expect(page.getByText(/^Room/)).toHaveCount(0)
})

test('AC-UI-16: edges fade only where there is more to scroll to', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!)
  const fades = (l: Locator) => l.getAttribute('data-fade')
  await page.goto('play.html#game/ten')
  for (const id of ['table-scroll', 'players-scroll']) {
    const box = page.getByTestId(id)
    await expect.poll(() => fades(box)).toBe('bottom')
    await box.evaluate((el) => el.scrollTo({ top: 40 }))
    await expect.poll(() => fades(box)).toBe('both')
    await box.evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
    await expect.poll(() => fades(box)).toBe('top')
  }
  await expect.poll(() => fades(page.getByTestId('rack-scroll'))).toBe('none')
  await page.goto('play.html#game/mockup')
  await expect.poll(() => fades(page.getByTestId('players-scroll'))).toBe('none')
  // Content that grows later is noticed too.
  const rack = page.getByTestId('rack-scroll')
  await expect.poll(() => fades(rack)).toBe('none')
  await rack.evaluate((el) => {
    for (let i = 0; i < 40; i++) el.append(el.children[0]!.cloneNode(true))
  })
  await expect.poll(() => fades(rack)).toBe('bottom')
})
