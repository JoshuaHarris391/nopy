/** Going from one journal entry to the next, with two fingers or the arrows. */
export const pageTurn = {
  /** Lands with a small overshoot and settles back onto the page. */
  turn: { ms: 1260, ease: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
  /** Back to the middle, when the fingers did not go far enough. */
  snap: { ms: 780, ease: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
  swipe: {
    /** How far the fingers go before the page turns. */
    threshold_px: 360,
    /** The page follows the fingers at this fraction of their way, which gives it weight. */
    follow: 0.15,
    /** The same when there is no page on that side. */
    resist: 0.05,
  },
  /** The pages at the sides, until they arrive. */
  sides: { tilt_degrees: 16, shrink: 0.08, fade: 0.5 },
}
