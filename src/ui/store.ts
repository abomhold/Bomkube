// One small store per game (docs/stack.md): the latest snapshot from the GameSource plus the
// player's uncommitted arrangement. Components never read it directly; GameScreen maps it to props.

import { createStore, type StoreApi } from 'zustand/vanilla'
import type { GameSnapshot, GameSource, Rules, TileId } from './contract'
import {
  type Arrangement,
  applyDraft,
  isDirty,
  locate,
  moveTile,
  type Place,
  rebase,
  reset,
  sameSets,
  select,
  setRackOrder,
  startArrangement,
  undo,
} from './model/arrangement'
import { derive } from './model/derive'
import { type SortBy, sortByColour, sortByValue } from './model/tiles'

export interface GameState {
  rules: Rules
  snap: GameSnapshot
  arr: Arrangement
  /** The order the rack is kept in; null once the player has arranged it by hand. */
  sortedBy: SortBy | null
  /** Set when the table changed under the player mid-arrangement (shown as a banner). */
  rebased: boolean
  /** History entry being looked at, or null for the live table. */
  viewing: number | null

  tap(id: TileId, side?: 'before' | 'after'): void
  tapSet(set: number): void
  tapTable(): void
  tapRack(): void
  place(id: TileId, place: Place): void
  undo(): void
  reset(): void
  sort(by: SortBy): void
  done(): void
  drawAndPass(): void
  view(turnNo: number | null): void
  dismissRebased(): void
  vote(noticeId: string, yes: boolean): void
  dismiss(noticeId: string): void
  chat(text: string): void
  playAgain(): void
  startNow(): void
}

export interface StoreOptions {
  draft?: TileId[][] | undefined
  selected?: TileId | undefined
}

export function createGameStore(source: GameSource, rules: Rules, opts: StoreOptions = {}): StoreApi<GameState> {
  const first = source.getSnapshot()
  let arr0 = startArrangement(first.table, first.rack)
  if (opts.draft) arr0 = applyDraft(arr0, opts.draft)
  if (opts.selected !== undefined) arr0 = select(arr0, opts.selected)
  // docs/ui.md, "Sorted rack and scroll hints": put the rack in order. Never an undo step.
  const sorted = (a: Arrangement, by: SortBy | null) =>
    by === null ? a : setRackOrder(a, (by === 'value' ? sortByValue : sortByColour)(first.deck, a.rack))

  const store = createStore<GameState>()((set, get) => {
    // The table can be edited on your turn, and not while looking at an earlier turn.
    const canEdit = () => get().viewing === null && derive(get().snap, get().arr, rules).yourTurn
    const update = (fn: (a: Arrangement) => Arrangement) => {
      const { arr, sortedBy } = get()
      const next = fn(arr)
      // A refused move returns the same object; keep it, callers compare by reference.
      if (next !== arr) set({ arr: sorted(next, sortedBy) })
    }
    const move = (id: TileId, place: Place) => {
      if (place.to === 'rack' && get().arr.rack.includes(id)) {
        // Dropped on the rack in general: a sorted rack already has it in its place.
        if (place.index === undefined && get().sortedBy)
          return update((a) => (a.selected === null ? a : select(a, null)))
        // Put at another spot in the rack: the player is arranging by hand from here on.
        const { arr } = get()
        const moved = moveTile(arr, id, place, canEdit())
        const reordered = moved.rack.join() !== arr.rack.join()
        return set({ arr: moved, sortedBy: reordered ? null : get().sortedBy })
      }
      update((a) => moveTile(a, id, place, canEdit()))
    }
    const placeSelected = (place: Place) => {
      const { selected } = get().arr
      if (selected !== null) move(selected, place)
    }

    return {
      rules,
      snap: first,
      arr: sorted(arr0, 'value'),
      sortedBy: 'value',
      rebased: false,
      viewing: null,

      tap(id, side = 'before') {
        const { arr } = get()
        const target = locate(arr, id)
        if (arr.selected === null || arr.selected === id || !target) return update((a) => select(a, id))
        const offset = side === 'after' ? 1 : 0
        if (target.in === 'set') placeSelected({ to: 'set', set: target.set, index: target.index + offset })
        else if (locate(arr, arr.selected)?.in === 'set') {
          placeSelected({ to: 'rack', index: target.index + offset })
          // Refused (a tile that was already on the table can't come back): select what was tapped instead.
          if (get().arr === arr) update((a) => select(a, id))
        } else update((a) => select(a, id))
      },
      tapSet(i) {
        const t = get().arr.table[i]
        if (t) placeSelected({ to: 'set', set: i, index: t.length })
      },
      tapTable() {
        placeSelected({ to: 'new' })
      },
      tapRack() {
        placeSelected({ to: 'rack' })
      },
      place(id, place) {
        move(id, place)
      },
      undo: () => update(undo),
      reset: () => update(reset),
      sort(by) {
        set({ sortedBy: by, arr: sorted(get().arr, by) })
      },
      done() {
        const { snap, arr } = get()
        if (derive(snap, arr, rules).play.ok) source.play(arr.table)
      },
      drawAndPass() {
        const { snap, arr } = get()
        if (!derive(snap, arr, rules).yourTurn) return
        update(reset)
        source.draw()
      },
      view: (turnNo) => set({ viewing: turnNo }),
      dismissRebased: () => set({ rebased: false }),
      vote: (id, yes) => source.vote(id, yes),
      dismiss: (id) => source.dismiss(id),
      chat: (text) => source.chat(text),
      playAgain: () => source.playAgain?.(),
      startNow: () => source.startNow?.(),
    }
  })

  source.subscribe(() => {
    const snap = source.getSnapshot()
    const { arr, sortedBy } = store.getState()
    const baseChanged =
      JSON.stringify(snap.table) !== JSON.stringify(arr.base.table) || snap.rack.join() !== arr.base.rack.join()
    if (!baseChanged) return store.setState({ snap })
    // Our own move landing is not a surprise (the source may reorder its sets); anything else
    // that moves the table under an arrangement in progress is.
    const surprised = !sameSets(snap.table, arr.table) && isDirty(arr)
    store.setState({
      snap,
      arr: sorted(rebase(arr, snap.table, snap.rack), sortedBy),
      rebased: store.getState().rebased || surprised,
    })
  })

  return store
}
