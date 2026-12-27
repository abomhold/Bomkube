// Thin helpers over the browser's WebRTC API, shared by the room shell and the handshake test page.

export type Log = (msg: string) => void

/** Public STUN servers, so a device can learn its outside address. */
export const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']

export function newPeer(stun: string[], log: Log, label: string): RTCPeerConnection {
  const pc = new RTCPeerConnection({ iceServers: stun.length ? [{ urls: stun }] : [] })
  pc.addEventListener('icegatheringstatechange', () => log(`${label} ICE gathering: ${pc.iceGatheringState}`))
  pc.addEventListener('iceconnectionstatechange', () => log(`${label} ICE connection: ${pc.iceConnectionState}`))
  pc.addEventListener('connectionstatechange', () => log(`${label} connection: ${pc.connectionState}`))
  pc.addEventListener('icecandidateerror', (e) => {
    const ev = e as RTCPeerConnectionIceErrorEvent
    log(`${label} candidate error ${ev.errorCode} ${ev.url ?? ''} ${ev.errorText ?? ''}`)
  })
  return pc
}

/** Wait until ICE gathering completes, or `ms` passes. Resolves to the time taken. */
export function gathered(pc: RTCPeerConnection, ms: number): Promise<number> {
  const start = performance.now()
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve(0)
      return
    }
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check)
      clearTimeout(timer)
      resolve(performance.now() - start)
    }
    const check = () => pc.iceGatheringState === 'complete' && done()
    const timer = setTimeout(done, ms)
    pc.addEventListener('icegatheringstatechange', check)
  })
}

/** Candidate types listed in an SDP, e.g. "host, srflx". */
export function candidateSummary(sdp: string): string {
  const types = [...sdp.matchAll(/a=candidate:\S+ \d+ (\S+) \d+ \S+ \d+ typ (\w+)/g)].map(
    (m) => `${m[2]}/${m[1]!.toLowerCase()}`,
  )
  return types.length ? types.join(', ') : 'none'
}

export interface PairInfo {
  local: string
  remote: string
  rttMs?: number | undefined
}

/** The candidate pair the connection settled on. */
export async function selectedPair(pc: RTCPeerConnection): Promise<PairInfo | undefined> {
  const stats = await pc.getStats()
  let pair: any
  stats.forEach((r: any) => {
    if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId)
  })
  if (!pair) {
    stats.forEach((r: any) => {
      if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair ??= r
    })
  }
  if (!pair) return undefined
  const describe = (id: string) => {
    const c: any = stats.get(id)
    return c
      ? `${c.candidateType}/${c.protocol}${c.networkType && c.networkType !== 'unknown' ? ` (${c.networkType})` : ''}`
      : '?'
  }
  return {
    local: describe(pair.localCandidateId),
    remote: describe(pair.remoteCandidateId),
    rttMs: typeof pair.currentRoundTripTime === 'number' ? pair.currentRoundTripTime * 1000 : undefined,
  }
}
