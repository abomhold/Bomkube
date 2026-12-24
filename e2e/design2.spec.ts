// docs/ui.md, "Design pass 2".
import { expect, type Page, test } from '@playwright/test'

const SIZES = [
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'wide', width: 1440, height: 900 },
]
const board = (page: Page) => page.getByRole('table', { name: 'Scoreboard' })
const table = (page: Page) => page.getByRole('region', { name: 'Table' })
const animation = (page: Page, name: string) =>
  table(page)
    .getByRole('button', { name, exact: true })
    .evaluate((el) => getComputedStyle(el).animationName)

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('play.html#game/mockup')
    })

    test('AC-UI-25: tapping a row explains it in words', async ({ page }) => {
      const words = 'Not opened yet · 16 tiles left · 0 points played'
      await expect(page.getByText(words)).toHaveCount(0)
      await board(page).getByRole('button', { name: 'Sam' }).click()
      await expect(page.getByText(words)).toBeVisible()
      await board(page).getByRole('button', { name: 'Jordan' }).click()
      await expect(page.getByText(words)).toHaveCount(0)
      await expect(page.getByText('11 tiles left · 39 points played')).toBeVisible()
      await board(page).getByRole('button', { name: 'Jordan' }).click()
      await expect(page.getByText('11 tiles left · 39 points played')).toHaveCount(0)
    })

    test('AC-UI-26: tiles left outweighs points; fewest tiles gets a crown', async ({ page }) => {
      const maya = board(page).getByRole('row').filter({ hasText: 'Maya' })
      if (size.name === 'wide') {
        // Phones have no points column (AC-UI-9).
        const sizes = await maya
          .getByRole('cell')
          .evaluateAll((cells) => cells.map((c) => Number.parseFloat(getComputedStyle(c).fontSize)))
        expect(sizes.at(-2)!).toBeGreaterThan(sizes.at(-1)!)
      }
      // Maya has the fewest (9) but is up next, so the arrow wins; in "ten", Ana (2 tiles) is just waiting.
      await page.goto('play.html#game/ten')
      const ana = board(page).getByRole('row').filter({ hasText: 'Ana' })
      await expect(ana.getByRole('img', { name: 'Fewest tiles' })).toBeVisible()
    })

    test('AC-UI-27: a placed tile lands; tiles already there do not', async ({ page }) => {
      expect(await animation(page, 'red 9')).toBe('none')
      await page.getByRole('button', { name: 'New set' }).click() // places the selected orange 8
      expect(await animation(page, 'orange 8')).toBe('tile-in')
    })

    test('AC-UI-28: a set flashes when it becomes valid', async ({ page }) => {
      const flash = () =>
        page.getByRole('group', { name: /^Set 6/ }).evaluate((el) => getComputedStyle(el).animationName)
      await page.getByRole('button', { name: 'orange 8', exact: true }).click() // deselect
      await page.getByRole('button', { name: 'blue 11', exact: true }).click()
      await table(page)
        .getByRole('button', { name: 'blue 8', exact: true })
        .click({ position: { x: 3, y: 10 } })
      await expect(page.getByRole('group', { name: 'Set 6: Not a set' })).toBeVisible()
      expect(await flash()).toBe('none')
      await page.getByRole('button', { name: 'Undo' }).click()
      await page.getByRole('button', { name: 'blue 11', exact: true }).click()
      await table(page)
        .getByRole('button', { name: 'blue 10', exact: true })
        .click({ position: { x: 28, y: 10 } })
      await expect(page.getByRole('group', { name: 'Set 6: 38' })).toBeVisible()
      expect(await flash()).toBe('set-ok')
    })

    test('AC-UI-29: the turn pill animates when the turn passes', async ({ page }) => {
      const pill = page.getByTestId('turn-pill')
      await pill.evaluate((el) => el.setAttribute('data-seen', '1'))
      const draw = page.getByRole('button', { name: 'Draw & pass' })
      await draw.click()
      await page.getByRole('button', { name: 'Confirm draw and pass' }).click()
      await expect(pill).toContainText("Maya's turn")
      // A fresh element: the old one (marked above) was replaced, so its entry animation plays.
      await expect(pill).not.toHaveAttribute('data-seen', '1')
      expect(await pill.evaluate((el) => getComputedStyle(el).animationName)).toBe('turn-in')
    })

    test('AC-UI-31: draw & pass needs two taps', async ({ page }) => {
      await page.clock.install()
      await page.goto('play.html#game/mockup')
      const pill = page.getByTestId('turn-pill')
      await page.getByRole('button', { name: 'Draw & pass' }).click()
      await expect(page.getByRole('button', { name: 'Confirm draw and pass' })).toHaveText('Tap again to draw')
      await expect(pill).toContainText('Your turn')
      await page.clock.fastForward(3500)
      await expect(page.getByRole('button', { name: 'Draw & pass' })).toBeVisible()
      await expect(pill).toContainText('Your turn')
      await page.getByRole('button', { name: 'Draw & pass' }).click()
      await page.getByRole('button', { name: 'Confirm draw and pass' }).click()
      await expect(pill).toContainText("Maya's turn")
    })

    test('AC-UI-32: sets sit in the middle of the felt', async ({ page }) => {
      // Deselect first: with a tile selected, the "New set" target joins the row and is not a set.
      await page.getByRole('button', { name: 'orange 8', exact: true }).click()
      await expect(page.getByRole('button', { name: 'New set' })).toHaveCount(0)
      const felt = (await table(page).boundingBox())!
      const boxes = await table(page)
        .getByRole('group')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))
      const left = Math.min(...boxes.map((b) => b.left)) - felt.x
      const right = felt.x + felt.width - Math.max(...boxes.map((b) => b.right))
      expect(Math.abs(left - right)).toBeLessThan(40)
      const above = Math.min(...boxes.map((b) => b.top)) - felt.y
      const below = felt.y + felt.height - Math.max(...boxes.map((b) => b.bottom))
      expect(Math.abs(above - below)).toBeLessThan(40)
      // A full table starts from the top and scrolls.
      await page.goto('play.html#game/ten')
      const first = (await table(page).getByRole('group').first().boundingBox())!
      const felt2 = (await table(page).boundingBox())!
      expect(first.y - felt2.y).toBeLessThan(40)
    })
  })
}

test.describe('review of design pass 2, phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 } })
  test.beforeEach(async ({ page }) => {
    await page.goto('play.html#game/mockup')
  })

  test('AC-UI-25: tapping a number in the row opens it too, not only the name', async ({ page }) => {
    await board(page).getByRole('row').filter({ hasText: 'Sam' }).getByRole('cell').last().click()
    await expect(page.getByText('Not opened yet · 16 tiles left · 0 points played')).toBeVisible()
  })

  test('AC-UI-31: "Tap again to draw" fits inside its button', async ({ page }) => {
    await page.getByRole('button', { name: 'Draw & pass' }).click()
    const fits = await page
      .getByRole('button', { name: 'Confirm draw and pass' })
      .evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
    expect(fits).toBe(true)
  })

  test('the "New set" target is sized to the phone tiles', async ({ page }) => {
    const box = (await page.getByRole('button', { name: 'New set' }).boundingBox())!
    expect(box.height).toBeLessThanOrEqual(46 + 12)
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 844, height: 390 } })
  test('AC-UI-30: no animations with reduce motion on', async ({ page }) => {
    await page.goto('play.html#game/mockup')
    await page.getByRole('button', { name: 'New set' }).click()
    expect(await animation(page, 'orange 8')).toBe('none')
    expect(await page.getByTestId('turn-pill').evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
    // Extending the built run with blue 11 makes a set valid, which would flash (AC-UI-28).
    await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name: 'blue 11', exact: true }).click()
    await table(page)
      .getByRole('button', { name: 'blue 10', exact: true })
      .click({ position: { x: 28, y: 10 } })
    const set = page.getByRole('group', { name: 'Set 6: 38' })
    await expect(set).toBeVisible()
    expect(await set.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  })
})

test.describe('the rest of the game, in portrait', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('AC-UI-33: home', async ({ page }) => {
    await page.goto('play.html#home')
    await expect(page.getByRole('textbox', { name: 'Your name' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create room' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Recent rooms' }).getByRole('listitem')).not.toHaveCount(0)
    await expect(page.getByTestId('rotate-prompt')).toHaveCount(0)
  })

  test('AC-UI-34: lobby', async ({ page }) => {
    await page.goto('play.html#lobby')
    await expect(page.getByRole('button', { name: 'Share link' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Copy' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Players' }).getByRole('listitem')).toHaveCount(4)
    for (const name of ['Deck', 'Opening points', 'Pace'])
      await expect(page.getByRole('combobox', { name })).toBeEnabled()
    await page.getByRole('button', { name: 'Start game' }).click()
    await expect(page.getByText(/Waiting for/)).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Pace' })).toBeDisabled()
  })

  test('AC-UI-34: lobby settings are read-only for people who joined', async ({ page }) => {
    await page.goto('play.html#lobby/guest')
    await expect(page.getByRole('combobox', { name: 'Pace' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Start game' })).toHaveCount(0)
  })

  test('AC-UI-35, AC-UI-36: result replaces the game, ranked', async ({ page }) => {
    await page.goto('play.html#game/over')
    await expect(page.getByRole('heading', { name: 'Maya wins' })).toBeVisible()
    await expect(page.getByText('Maya played their last tile')).toBeVisible()
    const rows = page.getByRole('table', { name: 'Scores' }).getByRole('row')
    await expect(rows.nth(0)).toContainText('Maya')
    await expect(rows.nth(0)).toContainText('+57')
    await expect(rows.nth(3)).toContainText('−40')
    await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Replay' })).toBeVisible()
    await expect(page.getByTestId('rotate-prompt')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Table' })).toHaveCount(0)
  })
})
