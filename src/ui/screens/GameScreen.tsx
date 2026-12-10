import { DndContext, DragOverlay } from '@dnd-kit/core'
import clsx from 'clsx'
import { useState } from 'react'
import type { StoreApi } from 'zustand'
import { useStore } from 'zustand'
import { ActionBar } from '../components/ActionBar'
import { ChatPanel } from '../components/ChatPanel'
import { Header } from '../components/Header'
import { HistoryTable } from '../components/HistoryTable'
import { type MobileTab, MobileTabs } from '../components/MobileTabs'
import { Rack } from '../components/Rack'
import { RotatePrompt } from '../components/RotatePrompt'
import { Scoreboard } from '../components/Scoreboard'
import { SidePanel } from '../components/SidePanel'
import { Table } from '../components/Table'
import { Tile } from '../components/Tile'
import { useNow, useScreenMode } from '../hooks'
import { unreadCount } from '../model/chat'
import { derive } from '../model/derive'
import { doneHint, nobodyOnline, openingLine, turnPill, waitingLine } from '../model/labels'
import { compactPlayers, tileSizeFor } from '../model/layout'
import { rankScores, reasonText } from '../model/result'
import { roomTag } from '../model/room'
import { tileFace } from '../model/tiles'
import type { GameState } from '../store'
import { Notices } from './Notices'
import { ResultScreen } from './ResultScreen'
import { useTileDrag } from './useTileDrag'
import { chatLines, historyRows, scoreRows, setViews } from './view'

/** The game screen (docs/ui.md, "Game screen layout"). Maps store state to component props. */
export function GameScreen({
  store,
  onLeave,
  onRematch,
}: {
  store: StoreApi<GameState>
  /** Shows a Leave button in the header. */
  onLeave?: () => void
  /** Makes Rematch on the result work. */
  onRematch?: () => void
}) {
  const s = useStore(store)
  const now = useNow()
  const { dragging, ...dnd } = useTileDrag(s)
  // Phone width only: the game and the chat are separate tabs.
  const [tab, setTab] = useState<MobileTab>('game')
  const [seen, setSeen] = useState(0)
  const mode = useScreenMode()
  const { snap, arr, rules } = s
  const d = derive(snap, arr, rules)
  const face = (id: number) => tileFace(snap.deck, id)
  const nameOf = (seat: number) => snap.players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`
  const turnName = nameOf(snap.turn.seat)

  // The game is over: the result replaces the game, in any orientation ("Design pass 2", 11).
  if (snap.result) {
    const winner = nameOf(snap.result.winner)
    return (
      <ResultScreen
        room={roomTag(snap.roomSecret).code}
        title={snap.result.winner === snap.you ? 'You win' : `${winner} wins`}
        reason={reasonText(snap.result.reason, winner)}
        rows={rankScores(snap.result, nameOf)}
        you={snap.you}
        onRematch={onRematch}
        onLeave={onLeave}
      />
    )
  }

  const viewing = s.viewing === null ? null : (snap.history.find((e) => e.turnNo === s.viewing) ?? null)
  const sets = viewing
    ? setViews(
        snap.deck,
        rules,
        viewing.table.map((tiles) => ({ tiles, changed: false })),
      )
    : setViews(snap.deck, rules, d.sets)
  const tilesOnTable = (viewing?.table ?? arr.table).reduce((n, x) => n + x.length, 0)

  const chatSeen = tab === 'chat' ? snap.chat.length : seen
  if (chatSeen !== seen) setSeen(chatSeen)
  const history = <HistoryTable rows={historyRows(snap, nameOf)} viewing={s.viewing} onView={s.view} />
  const left = snap.turn.deadline === null ? null : snap.turn.deadline - now

  return (
    <DndContext {...dnd}>
      {/* Wide screens: game | sidebar. Phones (landscape only): tab rail | game | narrow sidebar, or rail | chat. */}
      {/* In portrait the game stays mounted (so nothing is lost) but hidden and inert behind the prompt. */}
      <div
        className="grid h-dvh grid-cols-[auto_minmax(0,1fr)_200px] lg:grid-cols-[minmax(0,1fr)_340px]"
        inert={mode === 'rotate'}
        aria-hidden={mode === 'rotate'}
      >
        <div className="h-full lg:hidden">
          <MobileTabs tab={tab} unread={unreadCount(snap.chat, snap.you, seen)} onTab={setTab} />
        </div>
        {mode !== 'wide' && tab === 'chat' && (
          <section aria-label="Chat" className="col-span-2 flex min-h-0 flex-col bg-sidebar p-3 lg:hidden">
            <ChatPanel messages={chatLines(snap, nameOf)} onSend={s.chat} />
          </section>
        )}
        <main
          className={clsx('flex min-h-0 min-w-0 flex-col gap-2 p-2 lg:gap-4 lg:p-6', tab === 'chat' && 'max-lg:hidden')}
        >
          <Header
            room={roomTag(snap.roomSecret)}
            sync={snap.sync}
            pool={snap.poolCount}
            turnKey={snap.turn.seat}
            turn={turnPill(snap.turn, snap.you, turnName, snap.pace, now)}
            yourTurn={snap.turn.seat === snap.you}
            urgent={left !== null && left < 15_000 && left > 0}
            onLeave={onLeave}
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
          <div className="flex items-stretch gap-2 lg:flex-col lg:gap-4">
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
              hint={doneHint(d.play, d.dirty)}
              doneLabel={nobodyOnline(snap.sync) ? 'Send your move' : 'Done'}
              onUndo={s.undo}
              onReset={s.reset}
              onDraw={s.drawAndPass}
              onDone={s.done}
            />
          </div>
        </main>
        <aside
          className={clsx(
            'flex min-h-0 flex-col gap-4 overflow-y-auto border-l border-line bg-sidebar p-2 lg:gap-6 lg:overflow-visible lg:p-5',
            tab === 'chat' && 'max-lg:hidden',
          )}
        >
          <Scoreboard rows={scoreRows(snap, now)} compact={mode === 'phone' || compactPlayers(snap.players.length)} />
          {/* One copy of each panel: wide screens tab between chat and history; phones show history here. */}
          {mode === 'wide' ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <SidePanel chat={<ChatPanel messages={chatLines(snap, nameOf)} onSend={s.chat} />} history={history} />
            </div>
          ) : (
            <section aria-label="History">
              <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">History</h2>
              {history}
            </section>
          )}
        </aside>
      </div>
      {mode === 'rotate' && <RotatePrompt />}
      <DragOverlay>{dragging !== null && <Tile face={face(dragging)} selected />}</DragOverlay>
    </DndContext>
  )
}
