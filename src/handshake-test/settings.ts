import { $ } from './dom'

const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']

export function settings() {
  const stun = $<HTMLTextAreaElement>('stun').value.split(/\s+/).filter(Boolean)
  return {
    full: $<HTMLInputElement>('fullCodes').checked,
    timeoutMs: Math.max(5, Number($<HTMLInputElement>('timeout').value) || 30) * 1000,
    stun,
  }
}

export function loadSettings() {
  const saved = JSON.parse(localStorage.getItem('rumikube:settings') ?? '{}')
  $<HTMLTextAreaElement>('stun').value = (saved.stun ?? DEFAULT_STUN).join('\n')
  $<HTMLInputElement>('fullCodes').checked = !!saved.full
  $<HTMLInputElement>('timeout').value = String(saved.timeoutS ?? 30)
  for (const id of ['stun', 'fullCodes', 'timeout']) {
    $(id).addEventListener('change', () => {
      const s = settings()
      localStorage.setItem(
        'rumikube:settings',
        JSON.stringify({ stun: s.stun, full: s.full, timeoutS: s.timeoutMs / 1000 }),
      )
    })
  }
}
