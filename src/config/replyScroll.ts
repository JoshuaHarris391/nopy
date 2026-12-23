/** The one scroll that a reply makes when it no longer fits on the page. Try other numbers here: the page follows. */
export const replyScroll = {
  /** From where the page lies to where it lands, however far that is. */
  travel_ms: 1100,
  /**
   * The four numbers of a CSS cubic-bezier(). A higher first number gathers
   * speed for longer, a lower third one slows down for longer.
   */
  ease: [0.45, 0, 0.25, 1],
  /** Where the first line of the reply lands. Words fade over the first 44px (index.css), so not less than that. */
  first_line_from_top_px: 48,
}
