// Pass and play: covers the game while the device changes hands, so nobody sees another rack (docs/demo.md).

import { Button } from '../../components/Button'
import { JoinLayout, Title } from '../join/JoinLayout'

export function HandoverScreen(p: { name: string; onShow?: () => void }) {
  return (
    <JoinLayout>
      <Title sub="Their tiles stay hidden until they press the button.">Pass the device to {p.name}</Title>
      <Button variant="primary" size="lg" onClick={p.onShow}>
        I'm {p.name}: show my tiles
      </Button>
    </JoinLayout>
  )
}
