/** How long one word takes to come up out of the paper. */
export const FADE_MS = 700
/** How fast words appear while no more than a few are waiting. Several times faster than anyone reads. */
export const WORDS_PER_SECOND = 25
/** The last word starts to appear at most this long after a reply has ended, however long it is. */
export const MAX_LAG_MS = 3000

/** Over how long the pace changes, so that nobody sees it change. */
const EASE_MS = 400

/**
 * Decides when each word of a reply appears. Words arrive in bursts and leave
 * at a steady pace, a little faster while many are waiting. It only counts:
 * what the words are and how they look is decided elsewhere. Times are in
 * milliseconds on the caller's clock.
 */
export class InkPace {
  /** When each word began to appear. */
  readonly births: number[] = []
  private arrived = 0
  private perMs = WORDS_PER_SECOND / 1000
  private nextAt = 0
  private deadline = Infinity

  /** How many words are on the page. */
  get shown() { return this.births.length }
  get waiting() { return Math.max(0, this.arrived - this.shown) }

  /** So many words can be shown by now. */
  arrive(words: number, now: number) {
    this.advance(now)
    if (this.waiting === 0) { // a word that nothing is ahead of does not wait
      this.nextAt = Math.max(this.nextAt, now)
      this.perMs = WORDS_PER_SECOND / 1000
    }
    this.arrived = words
  }

  /** Nothing more will come. */
  end(now: number) {
    this.deadline = Math.min(this.deadline, now + MAX_LAG_MS)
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
    while (this.waiting > 0) {
      const at = Math.min(this.nextAt, this.deadline)
      if (at > now) return
      this.births.push(at)
      const left = this.deadline === Infinity ? MAX_LAG_MS / 2 : Math.max(1, this.deadline - at)
      const wanted = Math.max(WORDS_PER_SECOND / 1000, this.waiting / left)
      const ease = Math.min(EASE_MS, left / 4)
      this.perMs += (wanted - this.perMs) * (1 - Math.exp(-1 / this.perMs / ease))
      this.nextAt = at + 1 / this.perMs
    }
  }
}
