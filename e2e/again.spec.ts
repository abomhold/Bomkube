import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'
import { ask, browserFor, createRoom, drawOnTurn, letIn, players, welcome } from './rooms'

// ui.md, "Playing again": three players in one room, a tiny deck so each game ends in a few turns.

test.setTimeout(90_000)

interface Player {
  ctx: BrowserContext
  page: Page
  name: string
}

async function threeInAGame(browser: Browser): Promise<Player[]> {
  const mayaCtx = await browserFor(browser, { tinyDeck: true })
  const samCtx = await browserFor(browser)
  const anaCtx = await browserFor(browser)
  const room = await createRoom(mayaCtx, 'Maya')
  const s = await ask(samCtx, room.link, 'Sam')
  await welcome(samCtx, await letIn(mayaCtx, s.request, 'Sam'))
  const a = await ask(anaCtx, room.link, 'Ana')
  await welcome(anaCtx, await letIn(mayaCtx, a.request, 'Ana'))
  await players(room.page, 3)
  await expect(a.page.getByText('Not connected')).toHaveCount(0)
  await room.page.getByRole('button', { name: 'Start game' }).click()
  const all = [
    { ctx: mayaCtx, page: room.page, name: 'Maya' },
    { ctx: samCtx, page: s.page, name: 'Sam' },
    { ctx: anaCtx, page: a.page, name: 'Ana' },
  ]
  for (const p of all) await expect(p.page.getByRole('region', { name: 'Table' })).toBeVisible()
  return all
}

const playAgain = (p: Player) => p.page.getByRole('button', { name: 'Play again' })
const youreIn = (p: Player) => p.page.getByRole('button', { name: "You're in" })
const startWith = (p: Player, n: number) => p.page.getByRole('button', { name: `Start with ${n}` })

/** Draws on whoever is on turn until every page shows the result. */
async function playToTheEnd(ps: Player[]): Promise<void> {
  for (let i = 0; i < 30; i++) {
    let over = true
    for (const p of ps) if (!(await playAgain(p).isVisible()) && !(await youreIn(p).isVisible())) over = false
    if (over) return
    await drawOnTurn(ps.map((p) => p.page)).catch(() => {})
  }
  throw new Error('the game did not end')
}

test('AC-UI-45 and AC-UI-46: everyone taps Play again and the next game starts with no links', async ({ browser }) => {
  const ps = await threeInAGame(browser)
  const [maya, sam, ana] = ps as [Player, Player, Player]
  await playToTheEnd(ps)
  const tabs = ps.map((p) => p.ctx.pages().length)

  await playAgain(sam).click()
  await expect(youreIn(sam)).toBeDisabled()
  await expect(sam.page.getByText('Sam is in · waiting for Maya and Ana')).toBeVisible()
  await expect(maya.page.getByText('Sam is in · waiting for Maya and Ana')).toBeVisible()
  await playAgain(maya).click()
  await playAgain(ana).click()

  for (const p of ps) {
    await expect(p.page.getByRole('region', { name: 'Table' })).toBeVisible()
    await expect(p.page.getByTestId('turn-pill')).toBeVisible()
  }
  expect(ps.map((p) => p.ctx.pages().length)).toEqual(tabs)
  for (const p of ps) await expect(p.page.getByText(/Ask to join|Let .* in\?|welcome link/)).toHaveCount(0)
})

test('AC-UI-47: Start with N, once you and another are in; whoever is left out is told', async ({ browser }) => {
  const ps = await threeInAGame(browser)
  const [maya, sam, ana] = ps as [Player, Player, Player]
  await playToTheEnd(ps)

  await playAgain(sam).click()
  await expect(youreIn(sam)).toBeVisible()
  await expect(startWith(sam, 1)).toHaveCount(0)
  await expect(startWith(sam, 2)).toHaveCount(0)
  await playAgain(maya).click()
  await expect(startWith(sam, 2)).toBeVisible()
  await expect(startWith(maya, 2)).toBeVisible()
  await expect(startWith(ana, 2)).toHaveCount(0)

  await startWith(sam, 2).click()
  for (const p of [maya, sam]) await expect(p.page.getByRole('button', { name: 'Draw & pass' })).toBeVisible()
  await expect(ana.page.getByText('The next game started without you')).toBeVisible()
  await expect(ana.page.getByRole('region', { name: 'Table' })).toBeVisible()
})

test('AC-UI-48: Back to lobby opens the lobby of the same room, everyone still connected', async ({ browser }) => {
  const ps = await threeInAGame(browser)
  const [maya, sam] = ps as [Player, Player, Player]
  await playToTheEnd(ps)
  await sam.page.getByRole('button', { name: 'Back to lobby' }).click()
  await expect(sam.page.getByText('Invite your friends')).toBeVisible()
  await players(sam.page, 3)
  await expect(sam.page.getByText('Not connected')).toHaveCount(0)

  // The creator can start a fresh game from the lobby; everyone moves to it.
  await maya.page.getByRole('button', { name: 'Back to lobby' }).click()
  await maya.page.getByRole('button', { name: 'Start game' }).click()
  for (const p of ps) await expect(p.page.getByRole('button', { name: 'Draw & pass' })).toBeVisible()
})
