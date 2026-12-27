import { ActionBar } from '../ui/components/ActionBar'
import { Banner } from '../ui/components/Banner'
import { Button } from '../ui/components/Button'
import { ChatPanel } from '../ui/components/ChatPanel'
import { Header } from '../ui/components/Header'
import { HistoryTable } from '../ui/components/HistoryTable'
import { RotatePrompt } from '../ui/components/RotatePrompt'
import { Scoreboard } from '../ui/components/Scoreboard'
import { Table } from '../ui/components/Table'
import { ViewButtons } from '../ui/components/ViewButtons'
import { TILE_SIZES } from '../ui/model/layout'
import { face, historyFixture, rows, run } from './fixtures'
import { Example, Section } from './parts'

const room = { code: 'K7QM', hue: 140 }
const peers = [
  { name: 'Maya', state: 'connected' as const },
  { name: 'Jordan', state: 'connecting' as const },
  { name: 'Sam', state: 'lost' as const },
]
const smallTable = [
  { tiles: run('red', 9, 11), label: 'Run · 30', tone: 'normal' as const },
  { tiles: [face('blue', 7), face('orange', 7), face('black', 7)], label: 'Group · 21', tone: 'normal' as const },
]

export function StateSections() {
  return (
    <>
      <Section
        id="header"
        title="Header"
        note="The room shows a short code made from its link, not a name. Tap the sync status to see each connection."
      >
        <Example label="Synced, your turn">
          <Header room={room} sync={{ state: 'synced', peers }} pool={48} turn="Your turn · 1:42" yourTurn />
        </Example>
        <Example label="Syncing, someone else's turn, under 15 s (pulses)">
          <Header
            room={room}
            sync={{ state: 'syncing', peers }}
            pool={48}
            turn="Maya's turn · 0:09"
            yourTurn={false}
            urgent
          />
        </Example>
        <Example label="Offline, by mail (no countdown)">
          <Header room={room} sync={{ state: 'offline', peers }} pool={31} turn="Sam's turn" yourTurn={false} />
        </Example>
        <Example label="Local game: no room, with Leave">
          <Header
            room={null}
            sync={{ state: 'synced', peers: [] }}
            pool={31}
            turn="Your turn"
            yourTurn
            onLeave={() => {}}
          />
        </Example>
      </Section>

      <Section
        id="players"
        title="Scoreboard"
        note="A score table: status icon (hover for the words), tiles left, points played. From 7 players rows go compact and the current and next player stay on top."
      >
        <div className="grid gap-6 md:grid-cols-2">
          <Example label="4 players" className="rounded-2xl bg-sidebar p-4">
            <Scoreboard rows={rows(4)} compact={false} />
          </Example>
          <Example label="10 players, Maya's turn" className="rounded-2xl bg-sidebar p-4">
            <Scoreboard rows={rows(10, 1)} compact />
          </Example>
        </div>
      </Section>

      <Section
        id="banners"
        title="Banners"
        note="Network states that need the player's attention, shown above the table."
      >
        <div className="space-y-2">
          <Banner
            tone="vote"
            text="Maya's time is up. Skip their turn? 3 of 6 voted (4 needed)"
            actions={
              <span className="flex gap-2">
                <Button size="sm" variant="primary">
                  Skip
                </Button>
                <Button size="sm">Wait</Button>
              </span>
            }
          />
          <Banner
            tone="vote"
            text="Maya's time is up. Skip their turn? 4 of 6 voted (4 needed)"
            actions={<span className="text-muted">You voted skip</span>}
          />
          <Banner tone="info" text="Your turn was skipped while you were away. You drew 1 tile." onDismiss={() => {}} />
          <Banner tone="warn" text="The game caught up with moves you hadn't received." onDismiss={() => {}} />
          <Banner
            tone="info"
            text="The table changed while you were arranging. Your rack is kept."
            onDismiss={() => {}}
          />
          <Banner
            tone="warn"
            text="Couldn't connect to Maya directly. Try Wi-Fi instead of mobile data, or ask someone else to let you in."
            onDismiss={() => {}}
          />
          <Banner tone="info" text="The next game started without you. You can watch it." onDismiss={() => {}} />
        </div>
      </Section>

      <Section id="table" title="Table states">
        <div className="grid gap-6 md:grid-cols-2">
          <Example label="Your move is sending">
            <div className="flex h-64">
              <Table sets={smallTable} size={TILE_SIZES[0]!} sending readOnly />
            </div>
          </Example>
          <Example label="By mail: waiting for someone">
            <div className="flex h-64">
              <Table sets={smallTable} size={TILE_SIZES[0]!} waiting="Waiting for Sam (2 h)" readOnly />
            </div>
          </Example>
        </div>
      </Section>

      <Section
        id="tabs"
        title="Phones"
        note="Phones play in landscape only. Two header buttons open the chat (with an unread count) and the history in place of the board. The players and the action buttons share a slim column on the right. In portrait the game screen asks you to turn the phone."
      >
        <div className="flex flex-wrap items-start gap-6">
          <Example label="View buttons: on the board, 2 unread">
            <ViewButtons view="game" unread={2} />
          </Example>
          <Example label="On the chat">
            <ViewButtons view="chat" unread={0} />
          </Example>
          <Example label="Local game: history only">
            <ViewButtons view="history" unread={0} chat={false} />
          </Example>
          <Example label="Players and buttons" className="w-[124px] rounded-xl bg-sidebar p-2">
            <Scoreboard rows={rows(4)} compact slim />
            <ActionBar stacked canUndo canReset canDraw canDone={false} hint="Fix the sets marked red" />
          </Example>
          <Example label="Nobody online" className="w-[124px] rounded-xl bg-sidebar p-2">
            <ActionBar stacked canUndo canReset canDraw canDone doneLabel="Send your move" />
          </Example>
          <Example label="Portrait: turn your phone" className="w-72">
            <RotatePrompt fixed={false} />
          </Example>
        </div>
      </Section>

      <Section
        id="sidebar"
        title="Chat and history"
        note="History: one line per turn. A tick once the next player has built on it."
      >
        <div className="grid gap-6 md:grid-cols-2">
          <Example label="Chat" className="flex h-96 flex-col rounded-2xl bg-sidebar p-4">
            <ChatPanel
              messages={[
                { id: '1', seat: 1, name: 'Maya', text: 'that 12s group was rude' },
                { id: '2', seat: 2, name: 'Jordan', text: 'someone free the joker please' },
                { id: '3', seat: 3, name: 'Sam', text: 'drawing again... 16 tiles lol' },
              ]}
            />
          </Example>
          <Example
            label="History, one conflict, latest not settled yet"
            className="flex h-96 flex-col rounded-2xl bg-sidebar p-4"
          >
            <HistoryTable viewing={12} rows={historyFixture} />
          </Example>
        </div>
      </Section>
    </>
  )
}
