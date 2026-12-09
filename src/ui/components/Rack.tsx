import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import type { TileFace } from '../model/tiles'
import { Button } from './Button'
import { DragTile, type Side } from './DragTile'

export interface RackProps {
  tiles: TileFace[]
  selected?: number | null
  /** e.g. "opening needs 30 · this turn 27"; gold. Null once opened. */
  opening?: string | null
  onTile?: (id: number, side: Side) => void
  onRack?: () => void
  onSort?: (by: 'value' | 'colour') => void
}

/** Your rack (wood): header line, sort buttons, tiles that wrap and then scroll. */
export function Rack({ tiles, selected, opening, onTile, onRack, onSort }: RackProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'rack' })
  return (
    <section
      aria-label="Your rack"
      className={clsx(
        'wood min-w-0 flex-1 rounded-2xl px-4 pt-3 pb-4 shadow-lg max-lg:rounded-xl max-lg:px-2 max-lg:pt-1.5 max-lg:pb-2',
        isOver && 'ring-2 ring-gold/60',
      )}
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 max-lg:mb-0 max-lg:flex-nowrap max-lg:gap-x-1.5">
        <p className="mr-auto text-sm font-bold text-ink max-lg:truncate max-lg:text-xs">
          Your rack · {tiles.length} tiles
          {opening && <span className="text-gold"> · {opening}</span>}
        </p>
        <Button variant="wood" size="sm" onClick={() => onSort?.('value')} title="Sort by number">
          Sort 777
        </Button>
        <Button variant="wood" size="sm" onClick={() => onSort?.('colour')} title="Sort by colour and run">
          Sort 789
        </Button>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: tapping the rack returns the selected tile; tiles are buttons */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above */}
      <div
        ref={setNodeRef}
        onClick={onRack}
        className="flex max-h-[220px] min-h-[76px] flex-wrap content-start gap-1.5 overflow-y-auto pt-3 max-lg:max-h-[104px] max-lg:min-h-[52px] max-lg:gap-1 max-lg:pt-2"
      >
        {tiles.map((t) => (
          <DragTile key={t.id} face={t} selected={selected === t.id} onTap={onTile} />
        ))}
      </div>
    </section>
  )
}
