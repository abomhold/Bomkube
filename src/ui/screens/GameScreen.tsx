import { DndContext, DragOverlay } from '@dnd-kit/core'
import type { StoreApi } from 'zustand'
import { useStore } from 'zustand'
import { ActionBar } from '../components/ActionBar'
import { ChatPanel } from '../components/ChatPanel'
import { Header } from '../components/Header'
import { HistoryPanel } from '../components/HistoryPanel'
import { PlayersList } from '../components/PlayersList'
import { Rack } from '../components/Rack'
import { SidePanel } from '../components/SidePanel'
import { Table } from '../components/Table'
import { Tile } from '../components/Tile'
import { useNow } from '../hooks'
import { derive } from '../model/derive'
import { openingLine, turnPill, waitingLine } from '../model/labels'
import { compactPlayers, tileSizeFor } from '../model/layout'
import { roomTag } from '../model/room'
import { tileFace } from '../model/tiles'
import type { GameState } from '../store'
import { Notices } from './Notices'
import { useTileDrag } from './useTileDrag'
import { chatLines, historyLines, playerRows, setViews } from './view'

/** The game screen (docs/ui.md, "Game screen layout"). Maps store state to component props. */
export function GameScreen({ store }: { store: StoreApi<GameState> }) {
  const s = useStore(store)
  const now = useNow()
  const { dragging, ...dnd } = useTileDrag(s)
  const { snap, arr, rules } = s
  const d = derive(snap, arr, rules)
  const face = (id: number) => tileFace(snap.deck, id)
  const nameOf = (seat: number) => snap.players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`
  const turnName = nameOf(snap.turn.seat)

  const viewing = s.viewing === null ? null : (snap.history.find((e) => e.turnNo === s.viewing) ?? null)
  const sets = viewing
    ? setViews(
        snap.deck,
        rules,
        viewing.table.map((tiles) => ({ tiles, changed: false })),
      )
    : setViews(snap.deck, rules, d.sets)
  const tilesOnTable = (viewing?.table ?? arr.table).reduce((n, x) => n + x.length, 0)

  const nobodyOnline = snap.sync.peers.every((p) => p.state === 'lost')
  const left = snap.turn.deadline === null ? null : snap.turn.deadline - now

  return (
    <DndContext {...dnd}>
      <div className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="flex min-h-0 flex-col gap-4 p-3 sm:p-5 lg:p-6">
          <Header
            room={roomTag(snap.roomSecret)}
            sync={snap.sync}
            pool={snap.poolCount}
            turn={turnPill(snap.turn, snap.you, turnName, snap.pace, now)}
            yourTurn={snap.turn.seat === snap.you}
            urgent={left !== null && left < 15_000 && left > 0}
          />
          <Notices
            notices={snap.notices}
            rebased={s.rebased}
            nameOf={nameOf}
            onVote={s.vote}
            onDismiss={s.dismiss}
            onDismissRebased={s.dismissRebased}
          />
          <Table
            sets={sets}
            size={tileSizeFor(tilesOnTable)}
            selected={arr.selected}
            fresh={d.placed}
            readOnly={viewing !== null || !d.yourTurn}
            sending={snap.sending}
            waiting={d.yourTurn ? null : waitingLine(turnName, snap.pace, snap.turn, now)}
            overlay={
              viewing && (
                <div className="absolute inset-x-0 top-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => s.view(null)}
                    className="rounded-full bg-black/70 px-4 py-1.5 text-sm font-semibold text-ink"
                  >
                    Table after turn {viewing.turnNo} · <span className="text-gold">Back to now</span>
                  </button>
                </div>
              )
            }
            onTile={s.tap}
            onSet={s.tapSet}
            onEmpty={s.tapTable}
          />
          <Rack
            tiles={arr.rack.map(face)}
            selected={arr.selected}
            opening={openingLine(d.opened, snap.openingPoints, d.thisTurn)}
            onTile={s.tap}
            onRack={s.tapRack}
            onSort={s.sort}
          />
          <ActionBar
            canUndo={d.yourTurn && arr.past.length > 0}
            canReset={d.yourTurn && d.dirty}
            canDraw={d.yourTurn}
            canDone={d.play.ok}
            hint={d.yourTurn && d.dirty && !d.play.ok ? d.play.reason : null}
            doneLabel={nobodyOnline ? 'Send your move' : 'Done'}
            onUndo={s.undo}
            onReset={s.reset}
            onDraw={s.drawAndPass}
            onDone={s.done}
          />
        </main>
        <aside className="flex min-h-0 flex-col gap-6 border-line bg-sidebar p-4 sm:p-5 lg:border-l">
          <PlayersList rows={playerRows(snap, now)} compact={compactPlayers(snap.players.length)} />
          <SidePanel
            chat={<ChatPanel messages={chatLines(snap, nameOf)} onSend={s.chat} />}
            history={<HistoryPanel lines={historyLines(snap, nameOf)} viewing={s.viewing} onView={s.view} />}
          />
        </aside>
      </div>
      <DragOverlay>{dragging !== null && <Tile face={face(dragging)} selected />}</DragOverlay>
    </DndContext>
  )
}
