import { SETTLE_MS } from './inkMotion'
import { wordAnimation } from '../../config/wordAnimation'

const WORDS_PER_SECOND = wordAnimation.pace.words_per_second
/** A long reply goes a little faster while hundreds of words are waiting, but never faster than this. */
export const MOST_WORDS_PER_SECOND = Math.max(18, WORDS_PER_SECOND)

/** So many waiting words that they would take longer than this make the page go faster. */
const PATIENCE_MS = 15_000
/** Over how long the pace changes, so that nobody sees it change. */
const EASE_MS = 2000

/**
 * Decides when each word of a reply appears. The pace is the page's own. It
 * does not follow the provider: a page that keeps up with a fast one looks like
 * a stream of text, whatever the fade. It only counts: what the words are and
 * how they look is decided elsewhere. Times are in milliseconds on the
 * caller's clock.
 */
export class InkPace {
  /** When each word begins to appear. */
  readonly births: number[] = []
  private arrived = 0
  private perMs = WORDS_PER_SECOND / 1000
  private nextAt = 0

  /** How many words have their place on the page. */
  get shown() { return this.births.length }
  get waiting() { return Math.max(0, this.arrived - this.shown) }
  /** When every word that has its place has come to rest. */
  get settledAt() { return (this.births.at(-1) ?? -Infinity) + SETTLE_MS }

  /** So many words can be shown by now. */
  arrive(words: number, now: number) {
    this.advance(now)
    // A word that nothing is ahead of does not wait.
    if (this.waiting === 0) this.nextAt = Math.max(this.nextAt, now)
    this.arrived = words
  }

  /** Everything that arrived is on the page, as if it had always been. */
  showAll() {
    this.births.length = Math.max(this.shown, this.arrived)
    this.births.fill(-Infinity)
  }

  /**
   * Let time pass. After a while in which nothing was drawn, such as a hidden
   * window, the words that were due get the moment they would have appeared.
   */
  advance(now: number) {
    while (this.waiting > 0 && this.nextAt <= now) {
      this.births.push(this.nextAt)
      const wanted = Math.min(MOST_WORDS_PER_SECOND / 1000, Math.max(WORDS_PER_SECOND / 1000, this.waiting / PATIENCE_MS))
      this.perMs += (wanted - this.perMs) * (1 - Math.exp(-1 / this.perMs / EASE_MS))
      this.nextAt += 1 / this.perMs
    }
  }
}
