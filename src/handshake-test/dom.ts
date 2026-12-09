// DOM helpers shared by the test page.

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

const t0 = performance.now()

/** Append a timestamped line to the on-page log and the console. */
export function log(msg: string) {
  const s = ((performance.now() - t0) / 1000).toFixed(2).padStart(7)
  $('log').textContent += `${s}s  ${msg}\n`
  console.log(msg)
}

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export async function copy(text: string) {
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

export async function share(url: string, btn: HTMLButtonElement) {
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

export function flash(btn: HTMLButtonElement, text: string) {
  const old = btn.textContent
  btn.textContent = text
  setTimeout(() => (btn.textContent = old), 1500)
}
