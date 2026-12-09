import type { CSSProperties } from 'react'
import { ActionBar } from '../ui/components/ActionBar'
import { Rack } from '../ui/components/Rack'
import { Tile } from '../ui/components/Tile'
import { TileSet } from '../ui/components/TileSet'
import { TILE_SIZES } from '../ui/model/layout'
import { COLOUR_NAMES } from '../ui/model/tiles'
import { deck6, face, joker, run } from './fixtures'
import { Example, Section } from './parts'

const TOKENS = [
  ['page', 'Background'],
  ['sidebar', 'Sidebar'],
  ['line', 'Border'],
  ['line-strong', 'Border (strong)'],
  ['ink', 'Text'],
  ['muted', 'Muted text'],
  ['gold', 'Accent (gold)'],
  ['danger', 'Invalid'],
  ...COLOUR_NAMES.map((c) => [`tile-${c}`, `Tile ${c}`]),
] as const

export function TileSections() {
  return (
    <>
      <Section id="tokens" title="Colours" note="The design tokens from docs/ui.md. All live in src/ui/theme.css.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {TOKENS.map(([v, label]) => (
            <div key={v} className="overflow-hidden rounded-xl border border-line">
              <div className="h-14" style={{ background: `var(--color-${v})` }} />
              <p className="px-2 py-1.5 text-xs">
                {label}
                <br />
                <code className="text-muted">--color-{v}</code>
              </p>
            </div>
          ))}
          <div className="overflow-hidden rounded-xl border border-line">
            <div className="felt h-14" />
            <p className="px-2 py-1.5 text-xs">Felt</p>
          </div>
          <div className="overflow-hidden rounded-xl border border-line">
            <div className="wood h-14" />
            <p className="px-2 py-1.5 text-xs">Rack wood</p>
          </div>
        </div>
      </Section>

      <Section
        id="tiles"
        title="Tiles"
        note="Each colour has its own small marker under the number (circle, triangle, square, bar, diamond, plus) so red and orange don't rely on hue alone."
      >
        <Example label="Four colours, joker">
          <div className="felt flex flex-wrap gap-1.5 rounded-xl p-4">
            {(['blue', 'orange', 'red', 'black'] as const).map((c) =>
              [1, 7, 13].map((v) => <Tile key={`${c}${v}`} face={face(c, v)} />),
            )}
            <Tile face={joker()} />
          </div>
        </Example>
        <Example label="Six-colour deck">
          <div className="felt flex flex-wrap gap-1.5 rounded-xl p-4">
            {COLOUR_NAMES.map((c) => (
              <Tile key={c} face={face(c, 8, deck6)} />
            ))}
          </div>
        </Example>
        <Example label="States: normal, selected (lifted, gold ring), placed this turn (dot), dragging / sending (faded)">
          <div className="wood flex flex-wrap items-end gap-3 rounded-xl p-4 pt-6">
            <Tile face={face('blue', 4)} />
            <Tile face={face('orange', 8)} selected />
            <Tile face={face('red', 5)} fresh />
            <Tile face={face('black', 11)} faded />
          </div>
        </Example>
        <Example label="Sizes: the table shrinks tiles in steps as it fills">
          <div className="felt flex flex-wrap items-end gap-6 rounded-xl p-4">
            {TILE_SIZES.map((s) => (
              <div
                key={s.w}
                className="flex flex-col items-center gap-2"
                style={
                  { '--tile-w': `${s.w}px`, '--tile-h': `${s.h}px`, '--tile-font': `${s.font}px` } as CSSProperties
                }
              >
                <Tile face={face('red', 12)} />
                <span className="text-xs text-muted">
                  {s.w} × {s.h}
                </span>
              </div>
            ))}
          </div>
        </Example>
      </Section>

      <Section
        id="sets"
        title="Sets"
        note="A set and its label. Gold dashes: being built this turn. Red: not a valid set yet."
      >
        <div className="felt flex flex-wrap gap-6 rounded-xl p-5">
          <TileSet index={0} tiles={run('red', 9, 11)} label="Run · 30" tone="normal" />
          <TileSet
            index={1}
            tiles={[face('blue', 7), face('orange', 7), face('black', 7)]}
            label="Group · 21"
            tone="normal"
          />
          <TileSet
            index={2}
            tiles={[face('black', 3), face('black', 4), joker(), face('black', 6)]}
            label="Run · 18"
            tone="normal"
          />
          <TileSet index={3} tiles={run('blue', 8, 10)} label="Placing now · 27" tone="building" />
          <TileSet index={4} tiles={[face('red', 5), face('orange', 6)]} label="Not a set" tone="invalid" />
        </div>
      </Section>

      <Section id="rack" title="Rack and buttons">
        <Example label="Rack, before opening">
          <Rack
            tiles={[
              ...run('blue', 2, 6),
              face('red', 5),
              face('orange', 8),
              face('black', 8),
              joker(),
              face('black', 1),
            ]}
            selected={face('orange', 8).id}
            opening="opening needs 30 · this turn 27"
          />
        </Example>
        <Example label="Your turn, Done not allowed yet">
          <ActionBar canUndo canReset canDraw canDone={false} hint="Opening needs 30 points" />
        </Example>
        <Example label="Your turn, ready">
          <ActionBar canUndo canReset canDraw canDone />
        </Example>
        <Example label="Nobody online: Done becomes Send your move (move links)">
          <ActionBar canUndo canReset canDraw canDone doneLabel="Send your move" />
        </Example>
        <Example label="Not your turn">
          <ActionBar canUndo={false} canReset={false} canDraw={false} canDone={false} />
        </Example>
      </Section>
    </>
  )
}
