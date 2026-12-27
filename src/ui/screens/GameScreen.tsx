import { DndContext, DragOverlay } from '@dnd-kit/core'
import { useState } from 'react'
import type { StoreApi } from 'zustand'
import { useStore } from 'zustand'
import { ActionBar } from '../components/ActionBar'
import { Button } from '../components/Button'
import { ChatPanel } from '../components/ChatPanel'
import { Header } from '../components/Header'
import { HistoryTable } from '../components/HistoryTable'
import { Rack } from '../components/Rack'
import { RotatePrompt } from '../components/RotatePrompt'
import { Scoreboard } from '../components/Scoreboard'
import { ScrollFade } from '../components/ScrollFade'
import { SidePanel } from '../components/SidePanel'
import { Table } from '../components/Table'
import { Tile } from '../components/Tile'
import { type PhoneView, ViewButtons } from '../components/ViewButtons'
import { useNow, useScreenMode } from '../hooks'
import { unreadCount } from '../model/chat'
import { derive } from '../model/derive'
import { doneHint, nobodyOnline, openingLine, turnPill, waitingLine } from '../model/labels'
import { compactPlayers, tileSizeFor } from '../model/layout'
import { rematchLine } from '../model/rematch'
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
  local = false,
  onLeave,
  onRematch,
  onLobby,
}: {
  store: StoreApi<GameState>
  /** Everyone is at this device: no room, no connections, no chat (docs/demo.md). */
  local?: boolean
  /** Shows a Leave button in the header. */
  onLeave?: () => void
  /** Makes Rematch on the result work. */
  onRematch?: () => void
  /** Online games: Back to lobby on the result. */
  onLobby?: () => void
}) {
  const s = useStore(store)
  const now = useNow()
  const { dragging, ...dnd } = useTileDrag(s)
  // Phones only: chat and history open in place of the board.
  const [view, setView] = useState<PhoneView>('game')
  const [seen, setSeen] = useState(0)
  const mode = useScreenMode()
  const { snap, arr, rules } = s
  const d = derive(snap, arr, rules)
  const face = (id: number) => tileFace(snap.deck, id)
  const nameOf = (seat: number) => snap.players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`
  const turnName = nameOf(snap.turn.seat)

  // The game is over: the result replaces the game, in any orientation (AC-UI-35).
  if (snap.result) {
    const winner = nameOf(snap.result.winner)
    return (
      <ResultScreen
        room={local ? undefined : (snap.roomCode ?? roomTag(snap.roomSecret).code)}
        title={snap.result.winner === snap.you ? 'You win' : `${winner} wins`}
        reason={reasonText(snap.result.reason, winner)}
        rows={rankScores(snap.result, nameOf)}
        you={snap.you}
        onRematch={onRematch}
        onLeave={onLeave}
        again={
          snap.rematch
            ? {
                in: snap.rematch.in,
                line: rematchLine(snap.rematch),
                startWith: snap.rematch.startWith,
                onPlayAgain: s.playAgain,
                onStartWith: s.startNow,
                onLobby,
              }
            : undefined
        }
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

  const wide = mode === 'wide'
  const open: PhoneView = wide ? 'game' : view
  const chatSeen = open === 'chat' && mode === 'phone' ? snap.chat.length : seen
  if (chatSeen !== seen) setSeen(chatSeen)
  const history = (
    <HistoryTable
      rows={historyRows(snap, nameOf)}
      viewing={s.viewing}
      onView={(turnNo) => {
        // On a phone the tapped turn always opens; beside the board, tapping it again closes it.
        s.view(wide ? turnNo : (turnNo ?? s.viewing))
        setView('game')
      }}
    />
  )
  const chat = <ChatPanel messages={chatLines(snap, nameOf)} onSend={s.chat} />
  const left = snap.turn.deadline === null ? null : snap.turn.deadline - now

  // Under the rack on wide screens, at the bottom of the players column on phones.
  const actions = (
    <ActionBar
      stacked={!wide}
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
  )

  return (
    <DndContext {...dnd}>
      {/* Wide screens: game | sidebar with chat and history. Phones (landscape only): board | players and buttons. */}
      {/* In portrait the game stays mounted (so nothing is lost) but hidden and inert behind the prompt. */}
      <div
        className="grid h-dvh grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_340px]"
        inert={mode === 'rotate'}
        aria-hidden={mode === 'rotate'}
      >
        <main className="flex min-h-0 min-w-0 flex-col gap-2 pt-2 pr-2 pb-[max(8px,env(safe-area-inset-bottom))] pl-[max(8px,env(safe-area-inset-left))] lg:gap-4 lg:p-6">
          <Header
            room={local ? null : { ...roomTag(snap.roomSecret), code: snap.roomCode ?? roomTag(snap.roomSecret).code }}
            sync={snap.sync}
            views={
              !wide && (
                <ViewButtons
                  view={view}
                  unread={unreadCount(snap.chat, snap.you, seen)}
                  chat={!local}
                  onView={setView}
                />
              )
            }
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
          {open === 'game' ? (
            <>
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
              <Rack
                tiles={arr.rack.map(face)}
                selected={arr.selected}
                sortedBy={s.sortedBy}
                opening={openingLine(d.opened, snap.openingPoints, d.thisTurn)}
                onTile={s.tap}
                onRack={s.tapRack}
                onSort={s.sort}
              />
              {wide && actions}
            </>
          ) : (
            <section
              aria-label={open === 'chat' ? 'Chat' : 'History'}
              className="flex min-h-0 flex-1 flex-col rounded-xl bg-sidebar p-3"
            >
              {open === 'chat' ? chat : history}
            </section>
          )}
        </main>
        <aside className="flex min-h-0 w-[calc(124px+env(safe-area-inset-right))] flex-col gap-2 border-l border-line bg-sidebar pt-2 pr-[max(8px,env(safe-area-inset-right))] pb-[max(8px,env(safe-area-inset-bottom))] pl-2 lg:w-auto lg:gap-6 lg:p-5">
          {wide ? (
            <>
              <Scoreboard rows={scoreRows(snap, now)} compact={compactPlayers(snap.players.length)} />
              <div className="flex min-h-0 flex-1 flex-col">
                {local ? (
                  <>
                    <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">History</h2>
                    {history}
                  </>
                ) : (
                  <SidePanel chat={chat} history={history} />
                )}
              </div>
            </>
          ) : (
            <>
              <ScrollFade data-testid="players-scroll" className="min-h-0 flex-1">
                <Scoreboard rows={scoreRows(snap, now)} compact slim />
              </ScrollFade>
              {open === 'game' ? (
                actions
              ) : (
                <Button variant="primary" className="h-12! px-1.5! text-sm!" onClick={() => setView('game')}>
                  Back to game
                </Button>
              )}
            </>
          )}
        </aside>
      </div>
      {mode === 'rotate' && <RotatePrompt />}
      <DragOverlay>{dragging !== null && <Tile face={face(dragging)} selected />}</DragOverlay>
    </DndContext>
  )
}
