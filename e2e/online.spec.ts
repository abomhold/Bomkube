import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'

// Real WebRTC between browser contexts on one machine (docs/net.md, "The browser shell").
// Each context is one player's browser: its own storage, so its own key. A smoke test only:
// it proves nothing about NAT (AGENTS.md). STUN is switched off so it runs offline and fast.

const ORIGIN = 'http://localhost:4174'
test.setTimeout(60_000)

async function browserFor(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext()
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN })
  await ctx.addInitScript(() => localStorage.setItem('bomkube:stun', '[]'))
  return ctx
}

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

/** Clicks a Copy button and returns what it put on the clipboard (a copy can wait for its link). */
async function copy(page: Page, name: RegExp | string = /^Copy/): Promise<string> {
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await page.getByRole('button', { name }).first().click()
  await expect.poll(() => clipboard(page), { timeout: 10_000 }).not.toBe('')
  return clipboard(page)
}

async function createRoom(ctx: BrowserContext, name: string): Promise<{ page: Page; link: string }> {
  const page = await ctx.newPage()
  await page.goto('play.html#online')
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Create room' }).click()
  await expect(page.getByText('Invite your friends')).toBeVisible()
  return { page, link: await copy(page) }
}

/** The joiner opens the room link and copies their join request. */
async function ask(ctx: BrowserContext, link: string, name: string): Promise<{ page: Page; request: string }> {
  const page = await ctx.newPage()
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Ask to join' })).toBeVisible()
  await page.getByLabel('Your name').fill(name)
  const request = await copy(page)
  await expect(page.getByText('Waiting for someone to let you in')).toBeVisible()
  return { page, request }
}

/** A member opens the request in a new tab and copies the welcome link it shows. */
async function letIn(ctx: BrowserContext, request: string, name: string): Promise<string> {
  const page = await ctx.newPage()
  await page.goto(request)
  await expect(page.getByRole('heading', { name: `Let ${name} in?` })).toBeVisible()
  return copy(page)
}

async function welcome(ctx: BrowserContext, link: string): Promise<void> {
  const page = await ctx.newPage()
  await page.goto(link)
  await expect(page.getByText('Connected. Go back to your game tab')).toBeVisible()
  await page.close()
}

const players = (page: Page, n: number) => expect(page.getByRole('heading', { name: `Players · ${n}` })).toBeVisible()

test('AC-UI-52: a request and a welcome, each opened in a new tab, connect the joiner to the room', async ({
  browser,
}) => {
  const maya = await browserFor(browser)
  const sam = await browserFor(browser)
  const room = await createRoom(maya, 'Maya')
  const joiner = await ask(sam, room.link, 'Sam')
  await welcome(sam, await letIn(maya, joiner.request, 'Sam'))
  await expect(joiner.page.getByText('Invite your friends')).toBeVisible()
  await players(joiner.page, 2)
  await players(room.page, 2)
  await expect(joiner.page.getByText('Sam (you)')).toBeVisible()
})

test('AC-UI-50: a third player joins through one exchange and ends up connected to both others', async ({
  browser,
}) => {
  const [maya, sam, ana] = [await browserFor(browser), await browserFor(browser), await browserFor(browser)]
  const room = await createRoom(maya, 'Maya')
  const s = await ask(sam, room.link, 'Sam')
  await welcome(sam, await letIn(maya, s.request, 'Sam'))
  await players(s.page, 2)

  // Ana asks Sam, not Maya; the introduction does the rest.
  const a = await ask(ana, room.link, 'Ana')
  await welcome(ana, await letIn(sam, a.request, 'Ana'))
  await players(a.page, 3)
  await players(room.page, 3)
  await players(s.page, 3)
  // The lobby lists everyone who joined; nobody may be shown as not connected to Ana.
  await expect(a.page.getByText('Not connected')).toHaveCount(0)
})

test('AC-UI-51: a second tab of the same browser in the same room says it is open in another tab', async ({
  browser,
}) => {
  const maya = await browserFor(browser)
  const room = await createRoom(maya, 'Maya')
  const second = await maya.newPage()
  await second.goto(room.link)
  await expect(second.getByText('This room is open in another tab')).toBeVisible()
  await expect(second.getByText('Invite your friends')).toHaveCount(0)
})

test('AC-UI-53: a request opened with no room tab open makes the new tab the room tab', async ({ browser }) => {
  const maya = await browserFor(browser)
  const sam = await browserFor(browser)
  const room = await createRoom(maya, 'Maya')
  await room.page.close()
  const joiner = await ask(sam, room.link, 'Sam')

  const page = await maya.newPage()
  await page.goto(joiner.request)
  await expect(page.getByRole('heading', { name: 'Let Sam in?' })).toBeVisible()
  await welcome(sam, await copy(page))
  await players(joiner.page, 2)
  await players(page, 2)
})

test('AC-UI-54: a welcome no room tab answers shows the link, and pasting it in the waiting tab connects', async ({
  browser,
}) => {
  const maya = await browserFor(browser)
  const sam = await browserFor(browser)
  const room = await createRoom(maya, 'Maya')
  const joiner = await ask(sam, room.link, 'Sam')
  const link = await letIn(maya, joiner.request, 'Sam')

  // A chat app's own browser: no storage shared with Sam's, so no room tab answers.
  const inApp = await browserFor(browser)
  const page = await inApp.newPage()
  await page.goto(link)
  await expect(page.getByText('Paste this into your waiting tab')).toBeVisible()
  expect(await copy(page)).toBe(link)

  await joiner.page.getByRole('button', { name: 'Paste link' }).click()
  await players(joiner.page, 2)
  await players(room.page, 2)
})

const turnPill = (page: Page) => page.getByTestId('turn-pill')

/** Draws on whichever page is on turn; returns that page. */
async function drawOnTurn(pages: Page[]): Promise<Page> {
  await expect
    .poll(async () => {
      for (const p of pages) if ((await turnPill(p).textContent())?.includes('Your turn')) return true
      return false
    })
    .toBe(true)
  for (const p of pages) {
    if (!(await turnPill(p).textContent())?.includes('Your turn')) continue
    await p.getByRole('button', { name: 'Draw & pass' }).click()
    await p.getByRole('button', { name: 'Confirm draw and pass' }).click()
    await expect(turnPill(p)).not.toContainText('Your turn')
    return p
  }
  throw new Error('nobody on turn')
}

async function twoInLobby(browser: Browser) {
  const maya = await browserFor(browser)
  const sam = await browserFor(browser)
  const room = await createRoom(maya, 'Maya')
  const joiner = await ask(sam, room.link, 'Sam')
  await welcome(sam, await letIn(maya, joiner.request, 'Sam'))
  await players(room.page, 2)
  await expect(room.page.getByText('Sam', { exact: true })).toBeVisible()
  return { maya, sam, a: room.page, b: joiner.page, link: room.link }
}

const storedEvents = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('bomkube')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const count = req.result.transaction('events').objectStore('events').count()
          count.onsuccess = () => resolve(count.result)
        }
      }),
  )

test('AC-UI-49: two players join by links, the creator starts, and each plays a turn the other sees', async ({
  browser,
}) => {
  const { a, b } = await twoInLobby(browser)
  await expect(b.getByRole('button', { name: 'Start game' })).toHaveCount(0)
  await a.getByRole('button', { name: 'Start game' }).click()
  for (const p of [a, b]) await expect(p.getByRole('region', { name: 'Table' })).toBeVisible()

  const first = await drawOnTurn([a, b])
  const other = first === a ? b : a
  await expect(turnPill(other)).toContainText('Your turn')
  const second = await drawOnTurn([a, b])
  expect(second).toBe(other)
  await expect(turnPill(first)).toContainText('Your turn')
})

test('AC-UI-55: reloading the room tab after a move shows the game from storage, with no new move', async ({
  browser,
}) => {
  const { a, b } = await twoInLobby(browser)
  await a.getByRole('button', { name: 'Start game' }).click()
  const mover = await drawOnTurn([a, b])
  const before = await storedEvents(mover)
  await mover.reload()
  await expect(mover.getByRole('region', { name: 'Table' })).toBeVisible()
  await expect(turnPill(mover)).not.toContainText('Your turn')
  await expect(mover.getByRole('region', { name: 'Your rack' }).getByRole('button')).not.toHaveCount(0)
  expect(await storedEvents(mover)).toBe(before)
})

test('a player who joins after the start watches the game, without a rack or a turn', async ({ browser }) => {
  const { maya, a, link } = await twoInLobby(browser)
  await a.getByRole('button', { name: 'Start game' }).click()
  await expect(a.getByRole('region', { name: 'Table' })).toBeVisible()
  const ana = await browserFor(browser)
  const late = await ask(ana, link, 'Ana')
  await welcome(ana, await letIn(maya, late.request, 'Ana'))
  await expect(late.page.getByRole('region', { name: 'Table' })).toBeVisible()
  await expect(turnPill(late.page)).not.toContainText('Your turn')
  await expect(late.page.getByRole('button', { name: 'Draw & pass' })).toBeDisabled()
  await expect(
    late.page
      .getByRole('region', { name: 'Your rack' })
      .getByRole('button', { name: /^((blue|orange|red|black) \d+|joker)$/i }),
  ).toHaveCount(0)
  await expect(late.page.getByRole('button', { name: 'Maya' })).toBeVisible()
})
