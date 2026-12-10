// Which layout the game screen uses (docs/ui.md, "Phones: landscape only"). Pure.

/** Below this viewport width is a phone. Matches Tailwind's lg breakpoint used in the markup. */
export const WIDE_MIN_WIDTH = 1024

export type ScreenMode = 'wide' | 'phone' | 'rotate'

export function screenMode(width: number, height: number): ScreenMode {
  if (width >= WIDE_MIN_WIDTH) return 'wide'
  return height > width ? 'rotate' : 'phone'
}
