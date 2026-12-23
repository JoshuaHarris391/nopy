import { replyScroll } from '../../config/replyScroll'

/** Words fade over the last pixels of the view, and a line there is not in view. The height of `.conversation-words::after`. */
const BOTTOM_FADE = 56
const LANDING = replyScroll.first_line_from_top_px
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/** The page at one moment, in pixels. Compared with the next one to see what changed. */
interface Look {
  top: number
  width: number
  height: number
  head: number
  /** How long what is said is, without the title above it. */
  words: number
  /** Where the last line ends. The room below a reply does not count. */
  end: number
  /** The line the reader's place goes by: how far it is into which message, and how long that message is. */
  place: { row: Element; into: number; of: number } | null
}

/** How much of the way is done after this part of the time, by the curve in `replyScroll.ease`. */
function eased(time: number): number {
  const [x1, y1, x2, y2] = replyScroll.ease
  const curve = (p1: number, p2: number, t: number) => 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2
    if (curve(x1, x2, middle) < time) low = middle
    else high = middle
  }
  return curve(y1, y2, high)
}

/**
 * Where a conversation is scrolled to. While a reply fits, nothing moves. When
 * it grows out of view the page travels once, until the reply's first line is
 * at the top, and then lies still. Apart from that it only keeps the reader's
 * place when something around the words changes size.
 */
export class ConversationScroll {
  private look: Look
  /** The reply that is being written, and whether it has had its one scroll. */
  private reply: { scrolled: boolean } | null = null
  /** The page can be scrolled at least this far, onto empty paper below the words (`--room`). */
  private room = 0
  private travel: { way: number; start: number; top: number; frame: number } | null = null
  private view: HTMLElement
  private head: HTMLElement | null
  private lastMessage: () => HTMLElement | null

  constructor(view: HTMLElement, head: HTMLElement | null, lastMessage: () => HTMLElement | null) {
    this.view = view
    this.head = head
    this.lastMessage = lastMessage
    this.look = this.measure()
  }

  /**
   * A conversation opens at its end, where the writer left off, without
   * travelling there. `arriving`: its last message is a reply that is still
   * coming in. If that is too long for the view, it has had its scroll.
   */
  open(arriving: boolean) {
    const end = this.endOfPage()
    const top = arriving ? Math.min(end, this.topOfReply()) : end
    this.reply = arriving ? { scrolled: top < end } : null
    this.moveTo(top, 0)
  }

  /**
   * The writer sent a message or asked again, and there are dots where the
   * reply will come. If those are in view nothing moves, although the room
   * below the reply before, or that reply itself, has gone.
   */
  replyBegins() {
    this.stop()
    this.reply = { scrolled: false }
    // From before: a page that got shorter has been pulled back by now.
    const { top } = this.look
    const end = this.endOfPage()
    const stays = top <= this.topOfReply() && showsEnd({ ...this.measure(), top })
    this.moveTo(stays ? top : end, stays && top > end ? top : 0)
  }

  /** The words, the title above them or the view got another size. Called before that is drawn. */
  resized() {
    if (this.travel) {
      this.step(performance.now())
      return
    }
    const was = this.look
    const now = this.measure()
    const grew = now.width === was.width && now.words > was.words
    if (grew && this.reply && !this.reply.scrolled && showsEnd(was) && !showsEnd(now)) this.scrollToReply()
    else if (!this.reply || now.width !== was.width || now.height !== was.height || now.head !== was.head) this.keepPlace(was)
    this.look = this.measure()
  }

  /** The page was scrolled, by the writer or from here. */
  scrolled() {
    if (this.wasMoved()) this.stop()
    const was = this.look
    const now = this.measure()
    // `resized` is about to deal with a new size, and needs the place from before it.
    if (now.width === was.width && now.height === was.height && now.head === was.head && now.words === was.words) this.look = now
  }

  /** The page stays where it is. */
  stop() {
    if (this.travel) cancelAnimationFrame(this.travel.frame)
    this.travel = null
  }

  /**
   * The writer's hand ends the travelling. A page that moved is noticed anyway,
   * but only after the hand and the page have pulled at it for a frame.
   * Returns how to stop listening.
   */
  listen(): () => void {
    const { view } = this
    const stop = () => this.stop()
    const onWheel = (event: WheelEvent) => { if (event.deltaY) stop() }
    const onPointerDown = (event: PointerEvent) => { if (event.offsetX >= view.clientWidth) stop() } // on the scrollbar
    const onKeyDown = ({ key, target }: KeyboardEvent) => {
      if (SCROLL_KEYS.has(key) && !(target instanceof Element && target.closest('input, textarea'))) stop()
    }
    view.addEventListener('wheel', onWheel, { passive: true })
    view.addEventListener('touchmove', stop, { passive: true })
    view.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      view.removeEventListener('wheel', onWheel)
      view.removeEventListener('touchmove', stop)
      view.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }

  private scrollToReply() {
    this.reply!.scrolled = true
    const from = this.view.scrollTop
    const to = this.topOfReply()
    if (to <= from) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.moveTo(to, to)
      return
    }
    this.travel = { way: to - from, start: performance.now(), top: from, frame: requestAnimationFrame(this.tick) }
  }

  private tick = (now: number) => {
    if (this.wasMoved()) this.stop()
    else if (this.travel) this.step(now)
  }

  /** Go to where the page should be by now, and ask for the next frame until it is there. */
  private step(now: number) {
    const travel = this.travel!
    cancelAnimationFrame(travel.frame)
    const time = Math.min(1, Math.max(0, (now - travel.start) / replyScroll.travel_ms))
    // Counted back from the end, and that is asked again each time: a name that
    // arrives above moves the page along with the words, and nobody sees it.
    const to = this.topOfReply()
    this.moveTo(to - travel.way * (1 - eased(time)), to)
    travel.top = this.view.scrollTop
    if (time < 1) travel.frame = requestAnimationFrame(this.tick)
    else this.travel = null
  }

  /** The page is not where the travelling left it, so somebody else has scrolled. */
  private wasMoved() {
    return !!this.travel && Math.abs(this.view.scrollTop - this.travel.top) > 1
  }

  /**
   * Someone reading the end still sees the end, and someone reading further up
   * the same words. After the one scroll that is the first line of the reply.
   * WebKit does not see to this itself, so `overflow-anchor` is off.
   */
  private keepPlace(was: Look) {
    const { place } = was
    const scrolled = !!this.reply?.scrolled
    const atReply = scrolled && place?.row === this.lastMessage() && Math.abs(place!.into) <= 1
    let top = was.top
    if (place && (top > 0 || atReply)) {
      const row = this.placeOf(place.row)
      // Lines of another width break elsewhere, but as far into a message are about the same words.
      top = row.top - LANDING + (place.into > 0 ? place.into / place.of * row.height : place.into)
    }
    if (!atReply && showsEnd(was)) {
      const end = this.endOfPage()
      // On the room below the words, the end can be in view without being at the bottom.
      top = this.room ? Math.max(top, end) : end
    }
    this.moveTo(top, scrolled ? this.topOfReply() : this.room && top)
  }

  private measure(): Look {
    const { scrollTop: top, clientWidth: width, clientHeight: height, firstElementChild: column } = this.view
    const rows = [...(column?.children ?? [])].reverse()
    const head = this.head?.offsetHeight ?? 0
    const last = rows.length > 0 ? this.placeOf(rows[0]) : { top: 0, height: 0 }
    const end = last.top + last.height
    let place: Look['place'] = null
    for (const row of rows) {
      if (row === this.head) break
      const at = this.placeOf(row)
      place = { row, into: top + LANDING - at.top, of: at.height }
      if (place.into >= -1) break
    }
    return { top, width, height, head, words: end - head, end, place }
  }

  /** Where something is in the page, however far that is scrolled. */
  private placeOf(element: Element) {
    const { top, height } = element.getBoundingClientRect()
    return { top: top - this.view.getBoundingClientRect().top + this.view.scrollTop, height }
  }

  /** The scroll position with the reply's first line at the top. */
  private topOfReply() {
    const row = this.lastMessage()
    return row ? Math.max(0, Math.round(this.placeOf(row).top) - LANDING) : this.view.scrollTop
  }

  /** The scroll position with the last words, and the space under them, at the bottom. */
  private endOfPage() {
    const column = this.view.firstElementChild
    if (!column) return 0
    const { top, height } = this.placeOf(column)
    return Math.max(0, Math.ceil(top + height) - this.view.clientHeight)
  }

  /** In whole pixels, because WebKit drops fractions. `room`: how far the page can be scrolled at least. */
  private moveTo(top: number, room: number) {
    this.room = room
    this.view.style.setProperty('--room', `${room}px`)
    if (this.view.scrollTop !== Math.round(top)) this.view.scrollTop = Math.round(top)
    this.look = this.measure()
  }
}

function showsEnd({ end, top, height }: Pick<Look, 'end' | 'top' | 'height'>) {
  return end - top <= height - BOTTOM_FADE
}
