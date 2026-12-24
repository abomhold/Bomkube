import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import { ArrowDownWideNarrow } from 'lucide-react'
import type { TileFace } from '../model/tiles'
import { DragTile, type Side } from './DragTile'
import { ScrollFade } from './ScrollFade'

export type SortBy = 'value' | 'colour'

export interface RackProps {
  tiles: TileFace[]
  selected?: number | null
  /** The order the rack is kept in, or null when arranged by hand. */
  sortedBy?: SortBy | null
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
 * sort button that switches between number and colour order ("Less clutter", 4). On phones the
 * button sits on the top edge, so the tiles get the full width ("Phones: landscape only").
 */
export function Rack({ tiles, selected, sortedBy = null, opening, onTile, onRack, onSort }: RackProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'rack' })
  const next: SortBy = sortedBy === 'value' ? 'colour' : 'value'
  const sort = SORT_LABEL[next]
  return (
    <section
      aria-label="Your rack"
      className={clsx(
        'wood relative flex min-w-0 gap-2 rounded-2xl p-3 shadow-lg max-lg:rounded-xl max-lg:p-2',
        isOver && 'ring-2 ring-gold/60',
      )}
    >
      {opening && (
        <span className="absolute -top-2.5 left-3 rounded-full bg-page px-2 py-0.5 text-[11px] font-bold text-gold">
          {opening}
        </span>
      )}
      {/* Tapping the rack returns the selected tile; the tiles are buttons, so keyboards don't need it. */}
      <ScrollFade
        innerRef={setNodeRef}
        data-testid="rack-scroll"
        onClick={onRack}
        className="flex max-h-[220px] min-h-[76px] flex-1 flex-wrap content-start gap-1.5 pt-2.5 pb-1 max-lg:max-h-[110px] max-lg:min-h-[60px] max-lg:gap-1"
      >
        {tiles.map((t) => (
          <DragTile key={t.id} face={t} selected={selected === t.id} onTap={onTile} />
        ))}
      </ScrollFade>
      <button
        type="button"
        aria-label={sort.long}
        title={sort.long}
        onClick={() => onSort?.(next)}
        className="flex h-9 shrink-0 items-center gap-1 self-start rounded-lg bg-black/25 px-2 text-xs font-bold text-ink hover:bg-black/35 max-lg:absolute max-lg:-top-4 max-lg:right-3 max-lg:z-10 max-lg:h-8 max-lg:bg-page max-lg:hover:bg-line"
      >
        <ArrowDownWideNarrow className="size-4" aria-hidden="true" />
        {sort.short}
      </button>
    </section>
  )
}
