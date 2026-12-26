import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'
import { useState } from 'react'
import type { TileFace } from '../model/tiles'
import { DragTile, type Side } from './DragTile'

export type SetTone = 'normal' | 'building' | 'invalid'

export interface TileSetProps {
  index: number
  tiles: TileFace[]
  /** Shown only while building (points) or when invalid; null for settled sets. */
  label: string | null
  tone: SetTone
  selected?: number | null | undefined
  /** Tiles that have just arrived on the table. */
  fresh?: ReadonlySet<number> | undefined
  readOnly?: boolean | undefined
  onTile?: ((id: number, side: Side) => void) | undefined
  onSet?: ((index: number) => void) | undefined
}

/** A set on the table. Dashed gold with its points while being built; red with "Not a set" when invalid. */
export function TileSet({ index, tiles, label, tone, selected, fresh, readOnly, onTile, onSet }: TileSetProps) {
  // Flash once when the set turns into a valid set being built, not when it is first shown that way.
  const [wasOther, setWasOther] = useState(tone !== 'building')
  if (!wasOther && tone !== 'building') setWasOther(true)
  const flash = wasOther && tone === 'building'
  const { setNodeRef, isOver } = useDroppable({ id: `set:${index}`, disabled: readOnly ?? false })
  return (
    <div className="flex flex-col gap-1.5">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: tapping a set's edge appends; tapping its tiles (buttons) covers keyboard use */}
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a flex row of draggable tiles */}
      <div
        ref={setNodeRef}
        role="group"
        aria-label={label ? `Set ${index + 1}: ${label}` : `Set ${index + 1}`}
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
          flash && 'animate-set-ok motion-reduce:animate-none',
        )}
      >
        {tiles.map((t) => (
          <DragTile
            key={t.id}
            face={t}
            selected={selected === t.id}
            entering={fresh?.has(t.id)}
            disabled={readOnly}
            onTap={onTile}
          />
        ))}
      </div>
      {label && (
        <span
          className={clsx(
            'px-2 text-[11px] font-bold uppercase tracking-wider',
            tone === 'building' ? 'text-gold' : tone === 'invalid' ? 'text-danger' : 'text-muted',
          )}
        >
          {label}
        </span>
      )}
    </div>
  )
}
