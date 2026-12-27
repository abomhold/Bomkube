import type { PairInfo } from '../app/online/rtc'
import { $, copy, esc, flash } from './dom'
import { fmtDur } from './format'

export interface Result {
  at: string
  role: 'requester' | 'replier'
  outcome: 'connected' | 'failed' | 'timed out'
  thisDevice: string
  otherDevice?: string | undefined
  /** Requester: how long the request waited before the reply arrived. Replier: request age when opened. */
  requestAgeMs?: number | undefined
  /** Replier: how long its reply waited before the connection opened or failed. */
  replyWaitMs?: number | undefined
  /** Requester: from applying the reply to the channel opening. */
  connectMs?: number | undefined
  path?: PairInfo | undefined
  pingMs?: number | undefined
  codeChars: number
  codeMode: string
  candidates: string
  iceStates: string
}

export function summarize(r: Result): string {
  const lines = [
    `Rumikube handshake test, ${r.at}`,
    `Outcome: ${r.outcome.toUpperCase()}`,
    `Role: ${r.role}`,
    `This device: ${r.thisDevice}`,
    r.otherDevice && `Other device: ${r.otherDevice}`,
    r.requestAgeMs !== undefined &&
      `Request age when ${r.role === 'requester' ? 'reply arrived' : 'opened'}: ${fmtDur(r.requestAgeMs)}`,
    r.replyWaitMs !== undefined &&
      `Reply wait until ${r.outcome === 'connected' ? 'connected' : 'gave up'}: ${fmtDur(r.replyWaitMs)}`,
    r.connectMs !== undefined && `Time to connect after reply: ${fmtDur(r.connectMs)}`,
    r.path && `Path: ${r.path.local} → ${r.path.remote}`,
    r.pingMs !== undefined && `Ping: ${fmtDur(r.pingMs)}`,
    `Code: ${r.codeChars} chars (${r.codeMode})`,
    `My candidates: ${r.candidates}`,
    `ICE states: ${r.iceStates}`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function saveResult(r: Result) {
  const all: Result[] = JSON.parse(localStorage.getItem('rumikube:results') ?? '[]')
  all.unshift(r)
  localStorage.setItem('rumikube:results', JSON.stringify(all.slice(0, 50)))
  renderHistory()
}

export function renderHistory() {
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
    <button type="button" class="big" id="copyResult">Copy results</button>
    <button type="button" class="secondary" id="again">Start a new test</button>`
}

export function showResult(target: HTMLElement, r: Result, onAgain: () => void) {
  target.innerHTML = resultCard(r)
  target.querySelector<HTMLButtonElement>('#copyResult')!.onclick = (e) =>
    copy(summarize(r)).then(() => flash(e.target as HTMLButtonElement, 'Copied'))
  target.querySelector<HTMLButtonElement>('#again')!.onclick = onAgain
}
