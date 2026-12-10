// Rooms are identified by the secret in their link, not by a readable name (docs/net.md).
// The header shows a short fingerprint so players can tell two rooms apart, and say it aloud.

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ' // no 0/O, 1/I/L

/** FNV-1a, 32-bit. Not security: just a stable, well-spread fingerprint. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

/** Four characters, e.g. "K7QM", and a hue for the badge dot. */
export function roomTag(secret: string): { code: string; hue: number } {
  let h = fnv1a(secret)
  let code = ''
  for (let i = 0; i < 4; i++) {
    code += ALPHABET[h % ALPHABET.length]
    h = Math.floor(h / ALPHABET.length)
  }
  return { code, hue: fnv1a(`${secret}#hue`) % 360 }
}
