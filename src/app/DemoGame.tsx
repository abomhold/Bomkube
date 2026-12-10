import { useMemo } from 'react'
import { mockRules } from '../ui/mock/rules'
import { findScenario } from '../ui/mock/scenarios'
import { createMockSource } from '../ui/mock/source'
import { GameScreen } from '../ui/screens/GameScreen'
import { createGameStore } from '../ui/store'

/** The game screen driven by a mock scenario. Swap createMockSource for the log layer later. */
export function DemoGame({ scenario }: { scenario: string }) {
  const store = useMemo(() => {
    const sc = findScenario(scenario)
    const source = createMockSource(sc.snapshot(Date.now()))
    return createGameStore(source, mockRules, { draft: sc.draft, selected: sc.selected })
  }, [scenario])
  return <GameScreen store={store} />
}
