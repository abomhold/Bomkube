import { useEffect, useState } from 'react'
import { type ScreenMode, screenMode } from './model/screen'

/** The current time, updated every `ms`. For countdowns and "last seen" labels. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** The game screen's layout for the current viewport, kept up to date on resize and rotation. */
const readMode = () => screenMode(window.innerWidth, window.innerHeight)

export function useScreenMode(): ScreenMode {
  const [mode, setMode] = useState(readMode)
  useEffect(() => {
    const on = () => setMode(readMode())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return mode
}
