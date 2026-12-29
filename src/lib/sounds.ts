import { sound } from './store.ts'

let ctx: AudioContext | null = null
function tap(freq: number, length: number, gain: number, delay = 0) {
  ctx ??= new AudioContext()
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const vol = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(freq / 2, t + length)
  vol.gain.setValueAtTime(gain, t)
  vol.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(vol).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length)
}
export function play(kind: 'move' | 'capture' | 'check' | 'good' | 'bad') {
  // Browsers block audio until the first interaction; staying silent is fine.
  if (!sound.get() || !navigator.userActivation?.hasBeenActive) return
  if (kind === 'move') tap(260, 0.08, 0.25)
  if (kind === 'capture') { tap(200, 0.1, 0.35); tap(420, 0.05, 0.12) }
  if (kind === 'check') { tap(520, 0.1, 0.2); tap(660, 0.12, 0.15, 0.07) }
  if (kind === 'good') { tap(520, 0.12, 0.18); tap(780, 0.18, 0.18, 0.1) }
  if (kind === 'bad') tap(150, 0.2, 0.3)
}
export const playSan = (san: string) => play(/[+#]/.test(san) ? 'check' : san.includes('x') ? 'capture' : 'move')
