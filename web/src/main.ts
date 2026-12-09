import init, { decodeHandshake, encodeHandshake } from './wasm/handshake.js'
import { candidateSummary, gathered, newPeer, selectedPair, type PairInfo } from './rtc'

declare const __BUILD__: string

// ---------------------------------------------------------------------------
// Small helpers

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const view = $('view')
const logEl = $('log')
const t0 = performance.now()

function log(msg: string) {
  const s = ((performance.now() - t0) / 1000).toFixed(2).padStart(7)
  logEl.textContent += `${s}s  ${msg}\n`
  console.log(msg)
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function fmtDur(ms: number) {
  if (!Number.isFinite(ms)) return '?'
  if (ms < 1000) return `${Math.round(ms)} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)} s`
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function deviceName(): string {
  const ua = navigator.userAgent
  const os =
    /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /Windows/.test(ua) ? 'Windows'
    : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'unknown OS'
  const app = inAppName()
  const browser =
    /SamsungBrowser\/(\d+)/.exec(ua)?.[0] ?? /EdgA?\/(\d+)/.exec(ua)?.[0] ?? /CriOS\/(\d+)/.exec(ua)?.[0]
    ?? /FxiOS\/(\d+)/.exec(ua)?.[0] ?? /Firefox\/(\d+)/.exec(ua)?.[0] ?? /Chrome\/(\d+)/.exec(ua)?.[0]
    ?? (/Version\/(\d+[.\d]*).*Safari/.exec(ua) ? `Safari/${/Version\/(\d+)/.exec(ua)?.[1]}` : 'unknown browser')
  return `${os}, ${browser.replace('/', ' ')}${app ? `, in ${app}` : ''}`
}

function inAppName(): string | undefined {
  const ua = navigator.userAgent
  const apps: [RegExp, string][] = [
    [/FBAN|FBAV|FB_IAB/, 'Facebook/Messenger'], [/Instagram/, 'Instagram'], [/WhatsApp/, 'WhatsApp'],
    [/Line\//, 'LINE'], [/MicroMessenger/, 'WeChat'], [/Snapchat/, 'Snapchat'], [/musical_ly|TikTok/, 'TikTok'],
    [/Twitter/, 'X/Twitter'], [/Discord/, 'Discord'], [/Telegram/, 'Telegram'], [/GSA\//, 'Google app'],
    [/; wv\)/, 'an Android WebView'],
  ]
  return apps.find(([re]) => re.test(ua))?.[1]
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.append(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}

async function share(url: string, btn: HTMLButtonElement) {
  if (navigator.share) {
    try {
      await navigator.share({ url })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  await copy(url)
  flash(btn, 'Copied')
}

function flash(btn: HTMLButtonElement, text: string) {
  const old = btn.textContent
  btn.textContent = text
  setTimeout(() => (btn.textContent = old), 1500)
}

// ---------------------------------------------------------------------------
// Settings

const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']

function settings() {
  const stun = $<HTMLTextAreaElement>('stun').value.split(/\s+/).filter(Boolean)
  return {
    full: $<HTMLInputElement>('fullCodes').checked,
    timeoutMs: Math.max(5, Number($<HTMLInputElement>('timeout').value) || 30) * 1000,
    stun,
  }
}

function loadSettings() {
  const saved = JSON.parse(localStorage.getItem('rumikube:settings') ?? '{}')
  $<HTMLTextAreaElement>('stun').value = (saved.stun ?? DEFAULT_STUN).join('\n')
  $<HTMLInputElement>('fullCodes').checked = !!saved.full
  $<HTMLInputElement>('timeout').value = String(saved.timeoutS ?? 30)
  for (const id of ['stun', 'fullCodes', 'timeout']) {
    $(id).addEventListener('change', () => {
      const s = settings()
      localStorage.setItem('rumikube:settings', JSON.stringify({ stun: s.stun, full: s.full, timeoutS: s.timeoutMs / 1000 }))
    })
  }
}

// ---------------------------------------------------------------------------
// Codes and links

function makeCode(kind: 'request' | 'reply', sessionId: number, sdp: string): { code: string; mode: string } {
  const created = Math.floor(Date.now() / 1000)
  if (!settings().full) {
    try {
      return { code: encodeHandshake(kind, sessionId, created, sdp, true), mode: 'compact' }
    } catch (e) {
      log(`Compact code failed (${(e as Error).message}); using a full code`)
    }
  }
  return { code: encodeHandshake(kind, sessionId, created, sdp, false), mode: 'full' }
}

function linkFor(code: string) {
  return `${location.origin}${location.pathname}#c=${code}`
}

// ---------------------------------------------------------------------------
// Results

interface Result {
  at: string
  role: 'requester' | 'replier'
  outcome: 'connected' | 'failed' | 'timed out'
  thisDevice: string
  otherDevice?: string
  /** Requester: how long the request waited before the reply arrived. Replier: request age when opened. */
  requestAgeMs?: number
  /** Replier: how long its reply waited before the connection opened or failed. */
  replyWaitMs?: number
  /** Requester: from applying the reply to the channel opening. */
  connectMs?: number
  path?: PairInfo
  pingMs?: number
  codeChars: number
  codeMode: string
  candidates: string
  iceStates: string
}

function summarize(r: Result): string {
  const lines = [
    `Rumikube handshake test, ${r.at}`,
    `Outcome: ${r.outcome.toUpperCase()}`,
    `Role: ${r.role}`,
    `This device: ${r.thisDevice}`,
    r.otherDevice && `Other device: ${r.otherDevice}`,
    r.requestAgeMs !== undefined && `Request age when ${r.role === 'requester' ? 'reply arrived' : 'opened'}: ${fmtDur(r.requestAgeMs)}`,
    r.replyWaitMs !== undefined && `Reply wait until ${r.outcome === 'connected' ? 'connected' : 'gave up'}: ${fmtDur(r.replyWaitMs)}`,
    r.connectMs !== undefined && `Time to connect after reply: ${fmtDur(r.connectMs)}`,
    r.path && `Path: ${r.path.local} → ${r.path.remote}`,
    r.pingMs !== undefined && `Ping: ${fmtDur(r.pingMs)}`,
    `Code: ${r.codeChars} chars (${r.codeMode})`,
    `My candidates: ${r.candidates}`,
    `ICE states: ${r.iceStates}`,
  ]
  return lines.filter(Boolean).join('\n')
}

function saveResult(r: Result) {
  const all: Result[] = JSON.parse(localStorage.getItem('rumikube:results') ?? '[]')
  all.unshift(r)
  localStorage.setItem('rumikube:results', JSON.stringify(all.slice(0, 50)))
  renderHistory()
}

function renderHistory() {
  const all: Result[] = JSON.parse(localStorage.getItem('rumikube:results') ?? '[]')
  $('history').innerHTML = all.length
    ? all
        .map((r) => {
          const wait = r.role === 'requester' ? r.requestAgeMs : r.replyWaitMs
          return `<div class="hist"><span class="${r.outcome === 'connected' ? 'ok' : 'bad'}">${r.outcome}</span>
            · ${esc(r.role)} · waited ${fmtDur(wait ?? NaN)} · ${esc(new Date(r.at).toLocaleString())}
            ${r.path ? `· ${esc(r.path.local)}→${esc(r.path.remote)}` : ''}</div>`
        })
        .join('')
    : '<p class="hint">None yet.</p>'
}

function resultCard(r: Result) {
  const good = r.outcome === 'connected'
  const row = (k: string, v?: string) => (v ? `<tr><td>${k}</td><td>${esc(v)}</td></tr>` : '')
  return `
    <h2 class="${good ? 'ok' : 'bad'}">${good ? '✅ Connected' : r.outcome === 'failed' ? '❌ Connection failed' : '❌ Timed out'}</h2>
    <table>
      ${row('Request waited', r.requestAgeMs !== undefined ? fmtDur(r.requestAgeMs) : undefined)}
      ${row('Reply waited', r.replyWaitMs !== undefined ? fmtDur(r.replyWaitMs) : undefined)}
      ${row('Connect time', r.connectMs !== undefined ? fmtDur(r.connectMs) : undefined)}
      ${row('Path', r.path ? `${r.path.local} → ${r.path.remote}` : undefined)}
      ${row('Ping', r.pingMs !== undefined ? fmtDur(r.pingMs) : undefined)}
      ${row('This device', r.thisDevice)}
      ${row('Other device', r.otherDevice)}
      ${row('Code', `${r.codeChars} chars, ${r.codeMode}`)}
    </table>
    <button class="big" id="copyResult">Copy results</button>
    <button class="secondary" id="again">Start a new test</button>`
}

function showResult(target: HTMLElement, r: Result) {
  target.innerHTML = resultCard(r)
  target.querySelector<HTMLButtonElement>('#copyResult')!.onclick = (e) =>
    copy(summarize(r)).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
  target.querySelector<HTMLButtonElement>('#again')!.onclick = () => home()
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
    else if (m.t === 'result' && s.role === 'replier') finishReplier(s, m.result)
  }
}

const pongs = new Map<number, () => void>()

async function pingMedian(dc: RTCDataChannel): Promise<number | undefined> {
  const times: number[] = []
  for (let i = 0; i < 5; i++) {
    const ts = performance.now()
    const p = new Promise<boolean>((r) => pongs.set(ts, () => r(true)))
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
      <button class="big" id="start">Make a request link</button>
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
  const sessionId = crypto.getRandomValues(new Uint32Array(1))[0]
  const { code, mode } = makeCode('request', sessionId, sdp)
  const s: Session = {
    role: 'requester', sessionId, pc, madeAt: Date.now(), code, codeMode: mode,
    candidates: candidateSummary(sdp), iceStates: [], applied: false, done: false,
  }
  session = s
  trackIce(s)
  log(`Request ${sessionId.toString(16)} ready in ${fmtDur(gatherMs)}; ${code.length} chars (${mode}); candidates: ${s.candidates}`)
  wireChannel(dc, s, () => onRequesterOpen(s, dc))

  const link = linkFor(code)
  view.innerHTML = `
    <div class="card">
      <h2>1. Send this request</h2>
      <p class="hint">Keep this tab open. ${code.length}-character code.</p>
      <div class="link">${esc(link)}</div>
      <button class="big" id="share">Share request link</button>
      <button class="secondary" id="copyLink">Copy link</button>
    </div>
    <div class="card" id="waitCard">
      <h2>2. Waiting for a reply</h2>
      <p>Request made <span class="timer" data-since="${s.madeAt}">0:00</span> ago</p>
      <p class="hint">Open the reply link on this device, or paste it in the box below.</p>
      <p class="hint">Candidates: ${esc(s.candidates)}</p>
    </div>`
  $<HTMLButtonElement>('share').onclick = (e) => share(link, e.target as HTMLButtonElement)
  $<HTMLButtonElement>('copyLink').onclick = (e) => copy(link).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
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
    return finishRequester(s, 'failed', appliedAt)
  }
  const timeout = settings().timeoutMs
  const failed = new Promise<'failed'>((resolve) =>
    s.pc.addEventListener('connectionstatechange', () => s.pc.connectionState === 'failed' && resolve('failed')),
  )
  const outcome = await Promise.race([
    new Promise<'open'>((r) => (s.resolveOpen = () => r('open'))),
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
  showResult($('waitCard'), r)
  return r
}

async function startReply(d: { sessionId: number; created: number; sdp: string }) {
  endSession()
  const openedAt = Date.now()
  const requestAgeMs = openedAt - d.created * 1000
  view.innerHTML = `<div class="card"><p class="status">Got a request. Making a reply…</p></div>`
  const pc = newPeer(settings().stun, log, 'Replier')
  const s: Session = {
    role: 'replier', sessionId: d.sessionId, pc, madeAt: 0, code: '', codeMode: '',
    candidates: '', iceStates: [], applied: true, done: false,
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
  const { code, mode } = makeCode('reply', d.sessionId, sdp)
  Object.assign(s, { madeAt: Date.now(), code, codeMode: mode, candidates: candidateSummary(sdp) })
  trackIce(s)
  s.result = { requestAgeMs }
  log(`Reply ready in ${fmtDur(gatherMs)}; ${code.length} chars (${mode}); candidates: ${s.candidates}`)

  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' && !s.done) finishReplier(s, undefined, 'failed')
  })
  // Give up eventually so the result is recorded.
  setTimeout(() => !s.done && session === s && finishReplier(s, undefined, 'timed out'), 15 * 60 * 1000)

  const link = linkFor(code)
  view.innerHTML = `
    <div class="card">
      <h2>Send this reply back</h2>
      <p class="hint">The request was made about ${fmtDur(Math.max(0, requestAgeMs))} ago (by the two devices' clocks).</p>
      <div class="link">${esc(link)}</div>
      <button class="big" id="share">Share reply link</button>
      <button class="secondary" id="copyLink">Copy link</button>
      <button class="outline" id="copyCode">Copy code only</button>
    </div>
    <div class="card" id="waitCard">
      <h2>Waiting for them to open it</h2>
      <p>Reply made <span class="timer" data-since="${s.madeAt}">0:00</span> ago</p>
      <p class="hint">Keep this tab open. It connects when the other side opens your reply.</p>
    </div>`
  $<HTMLButtonElement>('share').onclick = (e) => share(link, e.target as HTMLButtonElement)
  $<HTMLButtonElement>('copyLink').onclick = (e) => copy(link).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
  $<HTMLButtonElement>('copyCode').onclick = (e) => copy(code).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
}

function onReplierOpen(s: Session) {
  s.result = { ...s.result, replyWaitMs: Date.now() - s.madeAt }
  $('waitCard').innerHTML = `<h2 class="ok">Connected after ${fmtDur(s.result.replyWaitMs!)}</h2><p class="hint">Measuring…</p>`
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
  showResult($('waitCard'), r)
}

// ---------------------------------------------------------------------------
// Getting a reply to the tab that is waiting for it

const bc = 'BroadcastChannel' in window ? new BroadcastChannel('rumikube-handshake') : undefined
const PENDING_KEY = 'rumikube:pending-reply'

function offerReplyToSession(code: string, from: string): boolean {
  let d
  try {
    d = decodeHandshake(code)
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
  if (m?.t === 'reply' && offerReplyToSession(m.code, 'another tab')) bc.postMessage({ t: 'ack', sid: m.sid })
})

function checkPending(from: string) {
  const raw = localStorage.getItem(PENDING_KEY)
  if (!raw) return
  const p = JSON.parse(raw)
  if (Date.now() - p.at < 60 * 60 * 1000 && offerReplyToSession(p.code, from)) bc?.postMessage({ t: 'ack', sid: p.sid })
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
         <button class="big" id="copyCode">Copy code</button></div>`
  if (!acked) $<HTMLButtonElement>('copyCode').onclick = (e) => copy(code).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
}

// ---------------------------------------------------------------------------
// Routing a code from the URL or the paste box

function handleCode(code: string, from: 'url' | 'paste') {
  let d
  try {
    d = decodeHandshake(code)
  } catch (e) {
    log(`Bad code from ${from}: ${(e as Error).message}`)
    alertCard(`That doesn't look like a handshake link: ${(e as Error).message}`)
    return
  }
  log(`Opened a ${d.kind} (${d.full ? 'full' : 'compact'}, session ${d.sessionId.toString(16)}) from ${from}`)
  if (d.kind === 'request') {
    if (session?.role === 'requester' && session.sessionId === d.sessionId) {
      alertCard('That is this tab\'s own request. Open it on the other device.')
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
  handleCode(m[1], 'url')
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
  await init()
  $('pasteBtn').onclick = () => {
    const v = $<HTMLTextAreaElement>('paste').value.trim()
    if (v) handleCode(v, 'paste')
    $<HTMLTextAreaElement>('paste').value = ''
  }
  $('copyHistory').onclick = (e) => {
    const all: Result[] = JSON.parse(localStorage.getItem('rumikube:results') ?? '[]')
    copy(all.map(summarize).join('\n\n')).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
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
