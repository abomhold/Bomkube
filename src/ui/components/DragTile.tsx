import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { MouseEvent } from 'react'
import type { TileFace } from '../model/tiles'
import { Tile } from './Tile'

export type Side = 'before' | 'after'

/** Which half of a tile was tapped: decides whether a placed tile goes before or after it. */
export function sideOf(e: MouseEvent<HTMLElement>): Side {
  const r = e.currentTarget.getBoundingClientRect()
  return e.clientX > r.left + r.width / 2 ? 'after' : 'before'
}

export const dragId = (id: number) => `tile:${id}`

export interface DragTileProps {
  face: TileFace
  selected?: boolean | undefined
  faded?: boolean | undefined
  entering?: boolean | undefined
  disabled?: boolean | undefined
  onTap?: ((id: number, side: Side) => void) | undefined
}

/** A tile that can be dragged, and dropped onto (to insert next to it). Needs a DndContext above it. */
export function DragTile({ face, selected, faded, entering, disabled, onTap }: DragTileProps) {
  const drag = useDraggable({ id: dragId(face.id), disabled: disabled ?? false })
  const drop = useDroppable({ id: dragId(face.id) })
  return (
    <Tile
      ref={(el) => {
        drag.setNodeRef(el)
        drop.setNodeRef(el)
      }}
      face={face}
      selected={selected}
      faded={faded || drag.isDragging}
      entering={entering}
      onClick={(e) => {
        e.stopPropagation()
        onTap?.(face.id, sideOf(e))
      }}
      {...drag.listeners}
      {...drag.attributes}
      // dnd-kit sets aria-pressed for its own drag state; ours means "selected".
      aria-pressed={selected ?? false}
    />
  )
}
