import type { CSSProperties, HTMLAttributes, Ref } from 'react'
import type { TileFace } from '../model/tiles'
import { ColourMarker } from './ColourMarker'

export interface TileProps extends HTMLAttributes<HTMLButtonElement> {
  face: TileFace
  selected?: boolean | undefined
  /** Faded, e.g. while being dragged or while a move is sending. */
  faded?: boolean | undefined
  /** Just arrived on the table: plays the landing animation once. */
  entering?: boolean | undefined
  ref?: Ref<HTMLButtonElement> | undefined
}

/** One tile. Size comes from the --tile-w / --tile-h / --tile-font CSS variables on a parent. */
export function Tile({ face, selected, faded, entering, style, ...rest }: TileProps) {
  const label = face.joker ? 'Joker' : `${face.colour} ${face.value}`
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      data-selected={selected ? 'true' : undefined}
      data-entering={entering ? 'true' : undefined}
      className="tile relative flex shrink-0 cursor-pointer touch-manipulation select-none flex-col items-center justify-center leading-none"
      style={{ opacity: faded ? 0.4 : 1, ...style } as CSSProperties}
      {...rest}
    >
      {face.joker ? (
        <JokerStar />
      ) : (
        <>
          <span style={{ color: `var(--color-tile-${face.colour})` }}>{face.value}</span>
          <ColourMarker colour={face.colour} />
        </>
      )}
    </button>
  )
}

export function JokerStar() {
  return (
    <svg viewBox="0 0 24 24" className="w-[0.85em]" aria-hidden="true">
      <path
        fill="var(--color-tile-red)"
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
      />
    </svg>
  )
}
