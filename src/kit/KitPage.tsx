import { DndContext } from '@dnd-kit/core'
import { Logo } from '../ui/components/Header'
import { ScreenSections } from './ScreenSections'
import { StateSections } from './StateSections'
import { TileSections } from './TileSections'

const NAV = [
  ['tokens', 'Colours'],
  ['tiles', 'Tiles'],
  ['sets', 'Sets'],
  ['rack', 'Rack & buttons'],
  ['header', 'Header'],
  ['players', 'Players'],
  ['banners', 'Banners'],
  ['table', 'Table states'],
  ['tabs', 'Phones'],
  ['sidebar', 'Chat & history'],
  ['joining', 'Joining'],
  ['rooms', 'Home, lobby, result'],
  ['games', 'Whole screens'],
] as const

/**
 * Every component in every state, with fake data (docs/stack.md, "Working with a non-coding designer").
 * Open play.html#kit on a phone. Nothing here is wired to a game; tapping does nothing.
 */
export function KitPage() {
  return (
    <DndContext>
      <nav className="sticky top-0 z-30 flex items-center gap-4 overflow-x-auto border-b border-line bg-page/95 px-4 py-3 backdrop-blur">
        <Logo />
        <span className="text-sm font-bold text-gold">Kit</span>
        {NAV.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}
            className="shrink-0 text-sm text-muted hover:text-ink"
          >
            {label}
          </button>
        ))}
      </nav>
      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <header className="py-8">
          <h1 className="text-3xl font-extrabold">Component kit</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Every piece of the game screen in every state, with fake data. Colours and sizes come from{' '}
            <code className="text-ink">src/ui/theme.css</code>; ask for a change in plain words ("make the felt blue",
            "rounder tiles") and it applies everywhere.
          </p>
        </header>
        <TileSections />
        <StateSections />
        <ScreenSections />
      </main>
    </DndContext>
  )
}
