import type { ColourName } from '../model/tiles'

// A small shape under the numeral so colours don't rely on hue alone (docs/ui.md).
// Each colour gets its own shape: red and orange are the pair that most needs it.
const SHAPES: Record<ColourName, string> = {
  blue: 'M6 3a3 3 0 1 1 0 6a3 3 0 1 1 0-6z', // circle
  orange: 'M6 2.5l3.5 6.5h-7z', // triangle
  red: 'M3 3h6v6h-6z', // square
  black: 'M1.5 5h9v2h-9z', // bar
  green: 'M6 2l4 4l-4 4l-4-4z', // diamond
  purple: 'M5 2h2v3h3v2h-3v3h-2v-3h-3v-2h3z', // plus
}

export function ColourMarker({ colour }: { colour: ColourName }) {
  return (
    <svg viewBox="0 0 12 12" className="mt-[0.12em] w-[0.38em]" aria-hidden="true">
      <path fill={`var(--color-tile-${colour})`} d={SHAPES[colour]} />
    </svg>
  )
}
