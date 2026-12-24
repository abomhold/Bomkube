import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import type { CSSProperties, ReactNode } from 'react'
import { useState } from 'react'
import { arrivals } from '../model/arrivals'
import type { TileSize } from '../model/layout'
import type { Side } from './DragTile'
import { ScrollFade } from './ScrollFade'
import { TileSet, type TileSetProps } from './TileSet'

export interface TableProps {
  sets: Omit<TileSetProps, 'index' | 'onTile' | 'onSet' | 'selected' | 'readOnly' | 'fresh'>[]
  size: TileSize
  selected?: number | null
  readOnly?: boolean
  /** "Sending your move…": faint overlay until a peer accepts it. */
  sending?: boolean
  /** "Waiting for Sam (2 h)" when playing by mail. */
  waiting?: string | null
  /** Shown over the top of the table, e.g. when looking at an earlier turn. */
  overlay?: ReactNode
  onTile?: (id: number, side: Side) => void
  onSet?: (index: number) => void
  onEmpty?: () => void
}

/**
 * The felt. Sets sit in the middle while they fit, then flow from the top and scroll ("Design pass 2", 8).
 * Tap or drop on empty felt to start a new set.
 */
export function Table(props: TableProps) {
  const { sets, size, selected, readOnly, sending, waiting, overlay, onTile, onSet, onEmpty } = props
  const { setNodeRef, isOver } = useDroppable({ id: 'table', disabled: readOnly })
  // Which tiles arrived with the latest change to the table: they play the landing animation.
  const ids = sets.flatMap((s) => s.tiles.map((t) => t.id))
  const [seen, setSeen] = useState(() => ({ ids, fresh: new Set<number>() as ReadonlySet<number> }))
  const next = arrivals(seen.ids, ids)
  if (next) setSeen({ ids, fresh: next })
  const fresh = next ?? seen.fresh
  const vars = { '--tile-w': `${size.w}px`, '--tile-h': `${size.h}px`, '--tile-font': `${size.font}px` }
  return (
    <section
      ref={setNodeRef}
      aria-label="Table"
      className={clsx(
        'felt relative flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-white/5 max-lg:min-h-0 max-lg:rounded-xl',
        isOver && 'ring-2 ring-gold/50',
      )}
      style={vars as CSSProperties}
    >
      {/* Tapping empty felt is a shortcut; the "New set" button below is the accessible way. */}
      <ScrollFade
        data-testid="table-scroll"
        className="flex min-h-0 flex-1 overflow-x-hidden p-5 max-lg:p-2.5"
        onClick={onEmpty}
      >
        {/* Auto margins centre the sets while they fit and never push them out of reach when they don't. */}
        <div className="m-auto flex flex-wrap content-start items-start justify-center gap-x-6 gap-y-4 max-lg:gap-x-3 max-lg:gap-y-2">
          {sets.map((s, i) => (
            <TileSet
              // biome-ignore lint/suspicious/noArrayIndexKey: sets have no identity beyond their position
              key={i}
              index={i}
              {...s}
              selected={selected}
              fresh={fresh}
              readOnly={readOnly}
              onTile={onTile}
              onSet={onSet}
            />
          ))}
          {!readOnly && selected != null && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onEmpty?.()
              }}
              className="new-set flex items-center justify-center rounded-xl border-2 border-dashed border-white/25 text-sm font-bold text-white/60 max-lg:text-xs"
            >
              New set
            </button>
          )}
        </div>
      </ScrollFade>
      {sending && (
        <div className="pointer-events-none absolute inset-0 flex items-start justify-center bg-black/25 pt-4">
          <span className="rounded-full bg-black/60 px-4 py-1.5 text-sm font-semibold text-ink">
            Sending your move…
          </span>
        </div>
      )}
      {waiting && !sending && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <span className="rounded-full bg-black/50 px-4 py-1.5 text-sm font-semibold text-ink">{waiting}</span>
        </div>
      )}
      {overlay}
    </section>
  )
}
