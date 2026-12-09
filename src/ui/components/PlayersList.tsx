import clsx from 'clsx'

export interface PlayerRowView {
  seat: number
  name: string
  /** "Thinking", "Last seen 3 h ago"…; null when there's nothing unusual to say. */
  status: string | null
  tiles: number
  current: boolean
  next: boolean
  you: boolean
  presence: 'online' | 'away' | 'offline'
  active: boolean
}

const AVATAR = [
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
  return AVATAR[seat % AVATAR.length]!
}

/** Players, current one highlighted. Compact rows from 7 players (docs/ui.md). */
export function PlayersList({ rows, compact }: { rows: PlayerRowView[]; compact: boolean }) {
  return (
    <section aria-label="Players">
      <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Players</h2>
      <ul className={clsx('flex flex-col', compact ? 'gap-1' : 'gap-2')}>
        {rows.map((r) => (
          <PlayerRow key={r.seat} row={r} compact={compact} />
        ))}
      </ul>
    </section>
  )
}

export function PlayerRow({ row: r, compact }: { row: PlayerRowView; compact: boolean }) {
  return (
    <li
      className={clsx(
        'flex items-center gap-3 rounded-xl border-2 px-3 max-lg:gap-2 max-lg:px-2',
        compact ? 'h-11' : 'h-16',
        r.current ? 'border-gold bg-gold/10' : 'border-transparent',
        !r.active && 'opacity-40',
      )}
    >
      <span
        className={clsx(
          'relative grid shrink-0 place-items-center rounded-full font-extrabold text-page',
          compact ? 'size-7 text-xs' : 'size-9 text-sm',
        )}
        style={{ background: avatarColour(r.seat) }}
      >
        {r.name.slice(0, 1).toUpperCase()}
        <span
          className={clsx(
            'absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-sidebar',
            r.presence === 'online' && 'bg-emerald-400',
            r.presence === 'away' && 'bg-gold',
            r.presence === 'offline' && 'bg-zinc-500',
          )}
          title={r.presence}
        />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className={clsx('block truncate font-bold', compact && 'text-sm')}>
          {r.name}
          {r.you && r.name !== 'You' && <span className="font-normal text-muted"> (you)</span>}
        </span>
        {line(r) && (
          <span className={clsx('block truncate text-muted', compact ? 'text-[11px]' : 'text-[13px]')}>{line(r)}</span>
        )}
      </span>
      <span className="rounded-md bg-black/40 px-2 py-0.5 text-sm font-bold tabular-nums">{r.tiles}</span>
    </li>
  )
}

/** The second line: the status if there is one, with "Up next" in front for the next player. */
function line(r: PlayerRowView): string | null {
  if (r.next && !r.current) return r.status ? `Up next · ${r.status}` : 'Up next'
  return r.status
}
