// Sending a link: the phone's share sheet where there is one, else the clipboard.

export async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    return false
  }
}

export async function shareLink(url: string): Promise<boolean> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ url })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
    }
  }
  return copyLink(url)
}

/** What the clipboard holds, or what the player types if the browser won't read it. */
export async function pastedText(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText()
  } catch {
    return prompt('Paste the link here')
  }
}
