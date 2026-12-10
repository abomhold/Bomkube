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
import { sortByColour, sortByValue } from './model/tiles'

export interface GameState {
  rules: Rules
  snap: GameSnapshot
  arr: Arrangement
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
  sort(by: 'value' | 'colour'): void
  done(): void
  drawAndPass(): void
  view(turnNo: number | null): void
  dismissRebased(): void
  vote(noticeId: string, yes: boolean): void
  dismiss(noticeId: string): void
  chat(text: string): void
}

export interface StoreOptions {
  draft?: TileId[][]
  selected?: TileId
}

export function createGameStore(source: GameSource, rules: Rules, opts: StoreOptions = {}): StoreApi<GameState> {
  const first = source.getSnapshot()
  let arr0 = startArrangement(first.table, first.rack)
  if (opts.draft) arr0 = applyDraft(arr0, opts.draft)
  if (opts.selected !== undefined) arr0 = select(arr0, opts.selected)

  const store = createStore<GameState>()((set, get) => {
    // The table can be edited on your turn, and not while looking at an earlier turn.
    const canEdit = () => get().viewing === null && derive(get().snap, get().arr, rules).yourTurn
    const update = (fn: (a: Arrangement) => Arrangement) => set({ arr: fn(get().arr) })
    const placeSelected = (place: Place) => {
      const { arr } = get()
      if (arr.selected === null) return false
      update((a) => moveTile(a, a.selected!, place, canEdit()))
      return true
    }

    return {
      rules,
      snap: first,
      arr: arr0,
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
        update((a) => moveTile(a, id, place, canEdit()))
      },
      undo: () => update(undo),
      reset: () => update(reset),
      sort(by) {
        const { snap, arr } = get()
        const order = by === 'value' ? sortByValue(snap.deck, arr.rack) : sortByColour(snap.deck, arr.rack)
        update((a) => setRackOrder(a, order))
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
    }
  })

  source.subscribe(() => {
    const snap = source.getSnapshot()
    const { arr } = store.getState()
    const baseChanged =
      JSON.stringify(snap.table) !== JSON.stringify(arr.base.table) || snap.rack.join() !== arr.base.rack.join()
    if (!baseChanged) return store.setState({ snap })
    // Our own move landing is not a surprise (the source may reorder its sets); anything else
    // that moves the table under an arrangement in progress is.
    const surprised = !sameSets(snap.table, arr.table) && isDirty(arr)
    store.setState({ snap, arr: rebase(arr, snap.table, snap.rack), rebased: store.getState().rebased || surprised })
  })

  return store
}
