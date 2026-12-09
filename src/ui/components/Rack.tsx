import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import { ArrowDownWideNarrow } from 'lucide-react'
import { useState } from 'react'
import type { TileFace } from '../model/tiles'
import { DragTile, type Side } from './DragTile'

export type SortBy = 'value' | 'colour'

export interface RackProps {
  tiles: TileFace[]
  selected?: number | null
  /** e.g. "Opening 27 / 30" before opening; null after. */
  opening?: string | null
  onTile?: (id: number, side: Side) => void
  onRack?: () => void
  onSort?: (by: SortBy) => void
}

const SORT_LABEL: Record<SortBy, { short: string; long: string }> = {
  value: { short: '777', long: 'Sort by number' },
  colour: { short: '789', long: 'Sort by colour' },
}

/**
 * Your rack (wood): just the tiles, a small opening note before you've opened, and one
 * sort button that switches between number and colour order ("Less clutter", 4).
 */
export function Rack({ tiles, selected, opening, onTile, onRack, onSort }: RackProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'rack' })
  const [next, setNext] = useState<SortBy>('value')
  const sort = SORT_LABEL[next]
  return (
    <section
      aria-label="Your rack"
      className={clsx(
        'wood relative flex min-w-0 flex-1 gap-2 rounded-2xl p-3 shadow-lg max-lg:rounded-xl max-lg:p-2',
        isOver && 'ring-2 ring-gold/60',
      )}
    >
      {opening && (
        <span className="absolute -top-2.5 left-3 rounded-full bg-page px-2 py-0.5 text-[11px] font-bold text-gold">
          {opening}
        </span>
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: tapping the rack returns the selected tile; tiles are buttons */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above */}
      <div
        ref={setNodeRef}
        onClick={onRack}
        className="flex max-h-[220px] min-h-[76px] flex-1 flex-wrap content-start gap-1.5 overflow-y-auto pt-2.5 max-lg:max-h-[104px] max-lg:min-h-[52px] max-lg:gap-1 max-lg:pt-2"
      >
        {tiles.map((t) => (
          <DragTile key={t.id} face={t} selected={selected === t.id} onTap={onTile} />
        ))}
      </div>
      <button
        type="button"
        aria-label={sort.long}
        title={sort.long}
        onClick={() => {
          onSort?.(next)
          setNext(next === 'value' ? 'colour' : 'value')
        }}
        className="flex h-9 shrink-0 items-center gap-1 self-start rounded-lg bg-black/25 px-2 text-xs font-bold text-ink hover:bg-black/35"
      >
        <ArrowDownWideNarrow className="size-4" aria-hidden="true" />
        {sort.short}
      </button>
    </section>
  )
}
