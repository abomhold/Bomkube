// The handshake test page: makes a request link, takes a reply, reports the result.
// Screens and flows live here; helpers are in the sibling modules.

import { candidateSummary, gathered, newPeer, selectedPair } from '../app/online/rtc'
import { decode, encode, type Kind } from '../net/codec'
import { deviceName, inAppName } from './device'
import { $, copy, esc, flash, log, share } from './dom'
import { clock, fmtDur, sleep } from './format'
import { type Result, renderHistory, saveResult, showResult, summarize } from './results'
import { loadSettings, settings } from './settings'

declare const __BUILD__: string

const view = $('view')

// ---------------------------------------------------------------------------
// Codes and links

async function makeCode(kind: Kind, sessionId: number, sdp: string): Promise<{ code: string; mode: string }> {
  const h = { kind, sessionId, created: Math.floor(Date.now() / 1000), sdp }
  if (!settings().full) {
    try {
      return { code: await encode(h, true), mode: 'compact' }
    } catch (e) {
      log(`Compact code failed (${(e as Error).message}); using a full code`)
    }
  }
  return { code: await encode(h, false), mode: 'full' }
}

function linkFor(code: string) {
  return `${location.origin}${location.pathname}#c=${code}`
}

// ---------------------------------------------------------------------------
// Session state (one test per tab at a time)

interface Session {
  role: 'requester' | 'replier'
  sessionId: number
  pc: RTCPeerConnection
  madeAt: number // Date.now() when our half was made
  code: string
  codeMode: string
  candidates: string
  iceStates: string[]
  applied: boolean
  done: boolean
  otherDevice?: string
  result?: Partial<Result>
  appliedAt?: number
  resolveOpen?: () => void
}

let session: Session | undefined

function endSession() {
  if (session && !session.done) session.pc.close()
  session = undefined
}

function trackIce(s: Session) {
  const t = () => fmtDur(Date.now() - s.madeAt)
  s.iceStates.push(`new@0`)
  s.pc.addEventListener('iceconnectionstatechange', () => s.iceStates.push(`${s.pc.iceConnectionState}@${t()}`))
}

// Timers: any element with data-since shows a ticking clock.
setInterval(() => {
  for (const el of document.querySelectorAll<HTMLElement>('[data-since]')) {
    el.textContent = clock(Date.now() - Number(el.dataset.since))
  }
}, 250)

// ---------------------------------------------------------------------------
// Data channel: hello, ping, and sharing the result

function wireChannel(dc: RTCDataChannel, s: Session, onOpen: () => void) {
  dc.onopen = () => {
    log('Data channel open')
    dc.send(JSON.stringify({ t: 'hello', device: deviceName() }))
    onOpen()
  }
  dc.onclose = () => log('Data channel closed')
  dc.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.t === 'hello') {
      s.otherDevice = m.device
      log(`Other device: ${m.device}`)
    } else if (m.t === 'ping') dc.send(JSON.stringify({ t: 'pong', ts: m.ts }))
    else if (m.t === 'pong') pongs.get(m.ts)?.()
    else if (m.t === 'result' && s.role === 'replier') void finishReplier(s, m.result)
  }
}

const pongs = new Map<number, () => void>()

async function pingMedian(dc: RTCDataChannel): Promise<number | undefined> {
  const times: number[] = []
  for (let i = 0; i < 5; i++) {
    const ts = performance.now()
    const p = new Promise<boolean>((r) => {
      pongs.set(ts, () => r(true))
    })
    dc.send(JSON.stringify({ t: 'ping', ts }))
    const got = await Promise.race([p, sleep(3000).then(() => false)])
    pongs.delete(ts)
    if (got) times.push(performance.now() - ts)
  }
  return times.length ? times.sort((a, b) => a - b)[Math.floor(times.length / 2)] : undefined
}

// ---------------------------------------------------------------------------
// Screens

function home() {
  endSession()
  view.innerHTML = `
    <div class="card">
      <h2>Start here</h2>
      <ol class="hint">
        <li>Tap the button. Send the link to the other device through any chat app.</li>
        <li>On the other device, open the link. It makes a reply link. Send that back.</li>
        <li>Open the reply link here (or paste it below). The page reports whether it connected and how long it took.</li>
      </ol>
      <p class="hint">To test delays, wait 10 s, 1 min, 5 min… before sending the reply. Keep this tab open meanwhile.</p>
      <button type="button" class="big" id="start">Make a request link</button>
    </div>`
  $('start').onclick = () => startRequest()
}

async function startRequest() {
  endSession()
  view.innerHTML = `<div class="card"><p class="status">Making a request… (finding this device's addresses)</p></div>`
  const s0 = settings()
  const pc = newPeer(s0.stun, log, 'Requester')
  const dc = pc.createDataChannel('test')
  await pc.setLocalDescription(await pc.createOffer())
  const gatherMs = await gathered(pc, 5000)
  const sdp = pc.localDescription!.sdp
  const sessionId = crypto.getRandomValues(new Uint32Array(1))[0]!
  const { code, mode } = await makeCode('request', sessionId, sdp)
  const s: Session = {
    role: 'requester',
    sessionId,
    pc,
    madeAt: Date.now(),
    code,
    codeMode: mode,
    candidates: candidateSummary(sdp),
    iceStates: [],
    applied: false,
    done: false,
  }
  session = s
  trackIce(s)
  log(
    `Request ${sessionId.toString(16)} ready in ${fmtDur(gatherMs)}; ${code.length} chars (${mode}); candidates: ${s.candidates}`,
  )
  wireChannel(dc, s, () => void onRequesterOpen(s, dc))

  const link = linkFor(code)
  view.innerHTML = `
    <div class="card">
      <h2>1. Send this request</h2>
      <p class="hint">Keep this tab open. ${code.length}-character code.</p>
      <div class="link">${esc(link)}</div>
      <button type="button" class="big" id="share">Share request link</button>
      <button type="button" class="secondary" id="copyLink">Copy link</button>
    </div>
    <div class="card" id="waitCard">
      <h2>2. Waiting for a reply</h2>
      <p>Request made <span class="timer" data-since="${s.madeAt}">0:00</span> ago</p>
      <p class="hint">Open the reply link on this device, or paste it in the box below.</p>
      <p class="hint">Candidates: ${esc(s.candidates)}</p>
    </div>`
  $<HTMLButtonElement>('share').onclick = (e) => share(link, e.target as HTMLButtonElement)
  $<HTMLButtonElement>('copyLink').onclick = (e) =>
    copy(link).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
}

async function applyReply(s: Session, sdp: string) {
  if (s.applied) {
    log('Reply already applied; ignoring another one')
    return
  }
  s.applied = true
  const appliedAt = Date.now()
  s.appliedAt = appliedAt
  const card = $('waitCard')
  const waited = appliedAt - s.madeAt
  log(`Applying reply after ${fmtDur(waited)}; their candidates: ${candidateSummary(sdp)}`)
  card.innerHTML = `
    <h2>Reply received after ${fmtDur(waited)}</h2>
    <p class="status gold">Connecting… <span class="timer" data-since="${appliedAt}">0:00</span></p>`
  s.result = { requestAgeMs: waited }
  try {
    await s.pc.setRemoteDescription({ type: 'answer', sdp })
  } catch (e) {
    log(`setRemoteDescription failed: ${(e as Error).message}`)
    finishRequester(s, 'failed', appliedAt)
    return
  }
  const timeout = settings().timeoutMs
  const failed = new Promise<'failed'>((resolve) => {
    s.pc.addEventListener('connectionstatechange', () => {
      if (s.pc.connectionState === 'failed') resolve('failed')
    })
  })
  const outcome = await Promise.race([
    new Promise<'open'>((r) => {
      s.resolveOpen = () => r('open')
    }),
    failed,
    sleep(timeout).then(() => 'timed out' as const),
  ])
  if (outcome !== 'open') finishRequester(s, outcome, appliedAt)
}

async function onRequesterOpen(s: Session, dc: RTCDataChannel) {
  if (s.done) return
  s.resolveOpen?.()
  const appliedAt = s.appliedAt ?? Date.now()
  s.result = { ...s.result, connectMs: Date.now() - appliedAt }
  await sleep(300) // let the hello arrive
  const pingMs = await pingMedian(dc)
  const path = await selectedPair(s.pc)
  const r = finishRequester(s, 'connected', appliedAt, { pingMs, path })
  if (r) dc.send(JSON.stringify({ t: 'result', result: r }))
}

function finishRequester(
  s: Session,
  outcome: Result['outcome'],
  appliedAt: number,
  extra: Partial<Result> = {},
): Result | undefined {
  if (s.done) return
  s.done = true
  const r: Result = {
    at: new Date().toISOString(),
    role: 'requester',
    outcome,
    thisDevice: deviceName(),
    otherDevice: s.otherDevice,
    requestAgeMs: s.result?.requestAgeMs,
    connectMs: outcome === 'connected' ? s.result?.connectMs : Date.now() - appliedAt,
    codeChars: s.code.length,
    codeMode: s.codeMode,
    candidates: s.candidates,
    iceStates: s.iceStates.join(', '),
    ...extra,
  }
  log(`Result:\n${summarize(r)}`)
  saveResult(r)
  showResult($('waitCard'), r, home)
  return r
}

async function startReply(d: { sessionId: number; created: number; sdp: string }) {
  endSession()
  const openedAt = Date.now()
  const requestAgeMs = openedAt - d.created * 1000
  view.innerHTML = `<div class="card"><p class="status">Got a request. Making a reply…</p></div>`
  const pc = newPeer(settings().stun, log, 'Replier')
  const s: Session = {
    role: 'replier',
    sessionId: d.sessionId,
    pc,
    madeAt: 0,
    code: '',
    codeMode: '',
    candidates: '',
    iceStates: [],
    applied: true,
    done: false,
  }
  session = s
  pc.ondatachannel = (ev) => wireChannel(ev.channel, s, () => onReplierOpen(s))
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp })
  } catch (e) {
    view.innerHTML = `<div class="card"><h2 class="bad">This request couldn't be read</h2><p>${esc((e as Error).message)}</p></div>`
    log(`setRemoteDescription(offer) failed: ${(e as Error).message}`)
    return
  }
  await pc.setLocalDescription(await pc.createAnswer())
  const gatherMs = await gathered(pc, 5000)
  const sdp = pc.localDescription!.sdp
  const { code, mode } = await makeCode('reply', d.sessionId, sdp)
  Object.assign(s, { madeAt: Date.now(), code, codeMode: mode, candidates: candidateSummary(sdp) })
  trackIce(s)
  s.result = { requestAgeMs }
  log(`Reply ready in ${fmtDur(gatherMs)}; ${code.length} chars (${mode}); candidates: ${s.candidates}`)

  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' && !s.done) void finishReplier(s, undefined, 'failed')
  })
  // Give up eventually so the result is recorded.
  setTimeout(() => !s.done && session === s && finishReplier(s, undefined, 'timed out'), 15 * 60 * 1000)

  const link = linkFor(code)
  view.innerHTML = `
    <div class="card">
      <h2>Send this reply back</h2>
      <p class="hint">The request was made about ${fmtDur(Math.max(0, requestAgeMs))} ago (by the two devices' clocks).</p>
      <div class="link">${esc(link)}</div>
      <button type="button" class="big" id="share">Share reply link</button>
      <button type="button" class="secondary" id="copyLink">Copy link</button>
      <button type="button" class="outline" id="copyCode">Copy code only</button>
    </div>
    <div class="card" id="waitCard">
      <h2>Waiting for them to open it</h2>
      <p>Reply made <span class="timer" data-since="${s.madeAt}">0:00</span> ago</p>
      <p class="hint">Keep this tab open. It connects when the other side opens your reply.</p>
    </div>`
  $<HTMLButtonElement>('share').onclick = (e) => share(link, e.target as HTMLButtonElement)
  $<HTMLButtonElement>('copyLink').onclick = (e) =>
    copy(link).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
  $<HTMLButtonElement>('copyCode').onclick = (e) =>
    copy(code).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
}

function onReplierOpen(s: Session) {
  s.result = { ...s.result, replyWaitMs: Date.now() - s.madeAt }
  $('waitCard').innerHTML =
    `<h2 class="ok">Connected after ${fmtDur(s.result.replyWaitMs!)}</h2><p class="hint">Measuring…</p>`
  // The requester sends the full result; if it never does, record our own view.
  setTimeout(() => !s.done && finishReplier(s, undefined, 'connected'), 8000)
}

async function finishReplier(s: Session, theirs: Result | undefined, outcome?: Result['outcome']) {
  if (s.done) return
  s.done = true
  const path = outcome === 'connected' || theirs ? await selectedPair(s.pc) : undefined
  const r: Result = {
    at: new Date().toISOString(),
    role: 'replier',
    outcome: theirs?.outcome ?? outcome ?? 'failed',
    thisDevice: deviceName(),
    otherDevice: s.otherDevice ?? theirs?.thisDevice,
    requestAgeMs: theirs?.requestAgeMs ?? s.result?.requestAgeMs,
    replyWaitMs: s.result?.replyWaitMs ?? Date.now() - s.madeAt,
    connectMs: theirs?.connectMs,
    path: path ?? (theirs?.path && { local: theirs.path.remote, remote: theirs.path.local }),
    pingMs: theirs?.pingMs,
    codeChars: s.code.length,
    codeMode: s.codeMode,
    candidates: s.candidates,
    iceStates: s.iceStates.join(', '),
  }
  log(`Result:\n${summarize(r)}`)
  saveResult(r)
  showResult($('waitCard'), r, home)
}

// ---------------------------------------------------------------------------
// Getting a reply to the tab that is waiting for it

const bc = 'BroadcastChannel' in window ? new BroadcastChannel('rumikube-handshake') : undefined
const PENDING_KEY = 'rumikube:pending-reply'

async function offerReplyToSession(code: string, from: string): Promise<boolean> {
  let d: Awaited<ReturnType<typeof decode>>
  try {
    d = await decode(code)
  } catch {
    return false
  }
  if (d.kind !== 'reply' || !session || session.role !== 'requester' || session.sessionId !== d.sessionId) return false
  log(`Reply arrived via ${from}`)
  localStorage.removeItem(PENDING_KEY)
  void applyReply(session, d.sdp)
  return true
}

bc?.addEventListener('message', (ev) => {
  const m = ev.data
  if (m?.t === 'reply') {
    void offerReplyToSession(m.code, 'another tab').then((ok) => ok && bc.postMessage({ t: 'ack', sid: m.sid }))
  }
})

function checkPending(from: string) {
  const raw = localStorage.getItem(PENDING_KEY)
  if (!raw) return
  const p = JSON.parse(raw)
  if (Date.now() - p.at > 60 * 60 * 1000) return
  void offerReplyToSession(p.code, from).then((ok) => ok && bc?.postMessage({ t: 'ack', sid: p.sid }))
}
window.addEventListener('storage', (e) => e.key === PENDING_KEY && checkPending('storage'))
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkPending('focus'))

async function deliverReply(code: string, sid: number) {
  view.innerHTML = `<div class="card"><h2>Passing the reply to your waiting tab…</h2></div>`
  localStorage.setItem(PENDING_KEY, JSON.stringify({ code, sid, at: Date.now() }))
  const acked = await new Promise<boolean>((resolve) => {
    const onMsg = (ev: MessageEvent) => ev.data?.t === 'ack' && ev.data.sid === sid && resolve(true)
    bc?.addEventListener('message', onMsg)
    bc?.postMessage({ t: 'reply', code, sid })
    setTimeout(() => {
      bc?.removeEventListener('message', onMsg)
      resolve(false)
    }, 4000)
  })
  log(acked ? 'Waiting tab confirmed the reply' : 'No waiting tab confirmed within 4 s')
  view.innerHTML = acked
    ? `<div class="card"><h2 class="ok">Done. Switch back to the tab that made the request.</h2>
         <p class="hint">You can close this tab.</p></div>`
    : `<div class="card"><h2 class="gold">No waiting tab answered</h2>
         <p>If the request tab is in this browser but asleep, switch to it now: it picks the reply up when it wakes.</p>
         <p>If this is a chat app's built-in browser, or another browser, copy the code and paste it into the request tab.</p>
         <div class="link">${esc(code)}</div>
         <button type="button" class="big" id="copyCode">Copy code</button></div>`
  if (!acked)
    $<HTMLButtonElement>('copyCode').onclick = (e) =>
      copy(code).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
}

// ---------------------------------------------------------------------------
// Routing a code from the URL or the paste box

async function handleCode(code: string, from: 'url' | 'paste') {
  let d: Awaited<ReturnType<typeof decode>>
  try {
    d = await decode(code)
  } catch (e) {
    log(`Bad code from ${from}: ${(e as Error).message}`)
    alertCard(`That doesn't look like a handshake link: ${(e as Error).message}`)
    return
  }
  log(`Opened a ${d.kind} (${d.full ? 'full' : 'compact'}, session ${d.sessionId.toString(16)}) from ${from}`)
  if (d.kind === 'request') {
    if (session?.role === 'requester' && session.sessionId === d.sessionId) {
      alertCard("That is this tab's own request. Open it on the other device.")
      return
    }
    void startReply({ sessionId: d.sessionId, created: d.created, sdp: d.sdp })
  } else if (session?.role === 'requester' && session.sessionId === d.sessionId) {
    void applyReply(session, d.sdp)
  } else if (from === 'url' && !session) {
    void deliverReply(code.replace(/^.*c=/, ''), d.sessionId)
  } else {
    alertCard('No request in this tab matches that reply. Paste it into the tab that made the request.')
  }
}

function alertCard(msg: string) {
  const el = document.createElement('div')
  el.className = 'notice'
  el.textContent = msg
  view.prepend(el)
  setTimeout(() => el.remove(), 8000)
}

function readHash() {
  const m = /[#&]c=([A-Za-z0-9_-]+)/.exec(location.hash)
  if (!m) return
  history.replaceState(null, '', location.pathname + location.search)
  void handleCode(m[1]!, 'url')
}

// ---------------------------------------------------------------------------

async function main() {
  $('build').textContent = __BUILD__
  loadSettings()
  renderHistory()
  const app = inAppName()
  if (app) $('inapp').hidden = false
  log(`Device: ${deviceName()}`)
  if (!('RTCPeerConnection' in window)) {
    view.innerHTML = `<div class="card"><h2 class="bad">This browser has no WebRTC</h2></div>`
    return
  }
  $('pasteBtn').onclick = () => {
    const v = $<HTMLTextAreaElement>('paste').value.trim()
    if (v) void handleCode(v, 'paste')
    $<HTMLTextAreaElement>('paste').value = ''
  }
  $('copyHistory').onclick = (e) => {
    const all: Result[] = JSON.parse(localStorage.getItem('rumikube:results') ?? '[]')
    void copy(all.map(summarize).join('\n\n')).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
  }
  $('clearHistory').onclick = () => {
    localStorage.removeItem('rumikube:results')
    renderHistory()
  }
  window.addEventListener('hashchange', readHash)
  window.addEventListener('beforeunload', (e) => {
    if (session && !session.done) e.preventDefault()
  })
  home()
  readHash()
}

void main()
