// Which edges of a scrolling box have more beyond them (docs/ui.md, AC-UI-16). Pure.

export type Fade = 'none' | 'top' | 'bottom' | 'both'

/** `slack` px of leftover scroll don't count: browsers round, and a tile's shadow isn't content. */
export function scrollFade(scrollTop: number, clientHeight: number, scrollHeight: number, slack = 4): Fade {
  const above = scrollTop > slack
  const below = scrollHeight - clientHeight - scrollTop > slack
  if (above && below) return 'both'
  return above ? 'top' : below ? 'bottom' : 'none'
}
