import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import type { TileFace } from '../model/tiles'
import { DragTile, type Side } from './DragTile'

export type SetTone = 'normal' | 'building' | 'invalid'

export interface TileSetProps {
  index: number
  tiles: TileFace[]
  label: string
  tone: SetTone
  selected?: number | null
  fresh?: ReadonlySet<number>
  readOnly?: boolean
  onTile?: (id: number, side: Side) => void
  onSet?: (index: number) => void
}

/** A set on the table with its label ("Run · 30"). Dashed gold while being built, red when invalid. */
export function TileSet({ index, tiles, label, tone, selected, fresh, readOnly, onTile, onSet }: TileSetProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `set:${index}`, disabled: readOnly })
  return (
    <div className="flex flex-col gap-1.5">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: tapping a set's edge appends; tapping its tiles (buttons) covers keyboard use */}
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a flex row of draggable tiles */}
      <div
        ref={setNodeRef}
        role="group"
        aria-label={`Set ${index + 1}: ${label}`}
        onClick={(e) => {
          e.stopPropagation()
          onSet?.(index)
        }}
        className={clsx(
          'flex gap-1 rounded-xl border-2 p-1.5 transition-colors',
          tone === 'normal' && 'border-transparent',
          tone === 'building' && 'border-dashed border-gold',
          tone === 'invalid' && 'border-dashed border-danger bg-danger/10',
          isOver && 'bg-gold/15',
        )}
      >
        {tiles.map((t) => (
          <DragTile
            key={t.id}
            face={t}
            selected={selected === t.id}
            fresh={fresh?.has(t.id)}
            disabled={readOnly}
            onTap={onTile}
          />
        ))}
      </div>
      <span
        className={clsx(
          'px-2 text-[11px] font-bold uppercase tracking-wider',
          tone === 'normal' && 'text-muted',
          tone === 'building' && 'text-gold',
          tone === 'invalid' && 'text-danger',
        )}
      >
        {label}
      </span>
    </div>
  )
}
