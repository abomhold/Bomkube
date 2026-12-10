import clsx from 'clsx'

const COLOURS = [
  '#f2c86b',
  '#6fcf97',
  '#7aa2f7',
  '#f28fad',
  '#c4a7e7',
  '#f6a35b',
  '#5fd3d3',
  '#e2e27a',
  '#ff8c7a',
  '#a3b8ff',
]

export function avatarColour(seat: number) {
  return COLOURS[seat % COLOURS.length]!
}

/** A round initial in the player's colour. */
export function Avatar({ seat, name, size = 'md' }: { seat: number; name: string; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'grid shrink-0 place-items-center rounded-full font-extrabold text-page',
        size === 'sm' ? 'size-5 text-[10px]' : 'size-7 text-xs',
      )}
      style={{ background: avatarColour(seat) }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}
