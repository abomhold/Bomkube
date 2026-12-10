import { type DragEndEvent, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'
import { useState } from 'react'
import type { TileId } from '../contract'
import { locate, type Place } from '../model/arrangement'
import type { GameState } from '../store'

const tileOf = (id: string | number) => Number(String(id).slice('tile:'.length))

/** Drag-and-drop wiring for the game screen: maps a drop target to a Place in the arrangement. */
export function useTileDrag(state: GameState) {
  const [dragging, setDragging] = useState<TileId | null>(null)
  // Mouse: a short distance before a drag starts, so clicks still select.
  // Touch: press and hold to drag, so a swipe that starts on a tile still scrolls the table or rack.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    if (!over) return
    const id = tileOf(active.id)
    const target = String(over.id)
    let place: Place | null = null
    if (target === 'table') place = { to: 'new' }
    else if (target === 'rack') place = { to: 'rack' }
    else if (target.startsWith('set:')) {
      const set = Number(target.slice(4))
      place = { to: 'set', set, index: state.arr.table[set]?.length ?? 0 }
    } else if (target.startsWith('tile:')) {
      const other = tileOf(target)
      if (other === id) return
      const a = active.rect.current.translated
      const after = a ? a.left + a.width / 2 > over.rect.left + over.rect.width / 2 : true
      const at = locate(state.arr, other)
      if (!at) return
      const index = at.index + (after ? 1 : 0)
      place = at.in === 'set' ? { to: 'set', set: at.set, index } : { to: 'rack', index }
    }
    if (place) state.place(id, place)
  }

  return {
    sensors,
    dragging,
    onDragStart: ({ active }: { active: { id: string | number } }) => setDragging(tileOf(active.id)),
    onDragEnd,
    onDragCancel: () => setDragging(null),
  }
}
