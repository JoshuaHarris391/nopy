import { wordAnimation } from '../../config/wordAnimation'

/**
 * Turns the numbers of wordAnimation.ts into the custom properties that the
 * keyframes at `.ink` in index.css read.
 */
const { direction, landing, colour } = wordAnimation

/** How long until nothing about a word changes any more. */
export const SETTLE_MS = Math.max(landing.travel_ms, colour.ink_ms, colour.saturation_ms)

/** WebKit before 17.2 has no curves of many points. Words then come in straight and stop without the drift. */
const drawsCurves = !!globalThis.CSS?.supports?.('animation-timing-function', 'linear(0, 1)')

/** How much of its way a word still has to go: 1 at the start, 0 in its place, less when it has drifted past. */
const left = (time: number) =>
  (1 - time) ** landing.softness - landing.overshoot_percent / 100 * Math.sin(Math.PI * time) * (1 - time)

function curve(at: (time: number) => number): string {
  const points = 40
  return `linear(${Array.from({ length: points + 1 }, (_, i) => at(i / points).toFixed(4)).join(', ')})`
}

/** The same for every word, so it is set once, on the reply. */
export const inkMotion: Record<string, string> = {
  '--travel': `${landing.travel_ms}ms`,
  '--landing': drawsCurves ? curve((time) => 1 - left(time)) : 'ease-out',
  // Out to the side and back while a word comes to its place.
  '--bending': drawsCurves ? curve((time) => Math.sin(Math.PI * Math.min(1, Math.max(0, left(time))))) : 'linear',
  '--ink-comes': `${colour.ink_ms}ms`,
  '--ink-greens': `${colour.saturation_ms}ms`,
  '--greenness': `${Math.min(100, colour.saturation_on_the_way_percent)}%`,
}

const eitherWay = () => Math.random() * 2 - 1
const em = (value: number) => `${value.toFixed(3)}em`

/** Which way one word comes, at random. The caller keeps it for as long as the word is on its way. */
export function newInkPath(): Record<string, string> {
  const angle = (direction.from_degrees + eitherWay() * direction.spread_degrees / 2) * Math.PI / 180
  const far = direction.distance_em * (1 - Math.random() * direction.distance_variation_percent / 100)
  const aside = drawsCurves ? far * eitherWay() * direction.curve_percent / 100 : 0
  const x = Math.sin(angle)
  const y = -Math.cos(angle)
  return {
    '--from-x': em(x * far),
    '--from-y': em(y * far),
    '--bend-x': em(-y * aside),
    '--bend-y': em(x * aside),
    '--tilt': `${(eitherWay() * landing.tilt_degrees).toFixed(2)}deg`,
  }
}
