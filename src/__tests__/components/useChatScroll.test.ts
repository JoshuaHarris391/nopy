import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useChatScroll } from '../../components/chat/useChatScroll'
import { replyScroll } from '../../config/replyScroll'
import type { ChatSession } from '../../types/chat'

const VIEW = 400
const TITLE = 100
/** Under the last message, in index.css. */
const SPACE = 80
const FIRST_LINE = replyScroll.first_line_from_top_px

const message = (id: string, role: 'user' | 'assistant', streaming = false) => ({ id, role, content: '', timestamp: '', streaming })
const talk = (...messages: ReturnType<typeof message>[]) => ({ id: 'a', messages }) as unknown as ChatSession

/**
 * An open conversation, in a view 400 pixels high. jsdom has no layout, so the
 * sizes are given here: a title of 100 pixels and messages below each other.
 * Like a browser, the page stops at its end and tells a ResizeObserver when it
 * gets longer. Time is run by hand. `earlier` is how long the message is that is
 * there already, which can be a reply that is still arriving.
 */
function conversation(earlier: number, stillArriving = false) {
  const view = document.createElement('div')
  const column = view.appendChild(document.createElement('div'))
  const head = column.appendChild(document.createElement('div'))
  const heights = new Map<Element, number>([[head, TITLE]])
  const topOf = (row: Element) => {
    let top = 0
    for (const other of column.children) { if (other === row) break; top += heights.get(other)! }
    return top
  }
  const words = () => [...heights.values()].reduce((sum, height) => sum + height, 0)
  const furthest = () => Math.max(0, words() + SPACE - VIEW, parseFloat(view.style.getPropertyValue('--room')) || 0)
  let at = 0
  /** Every position the page was moved to. */
  const positions: number[] = []
  const fromTop = (row: Element) => topOf(row) - view.scrollTop
  const box = (y: number, height: number) => () => ({ top: y, height }) as DOMRect
  Object.defineProperties(view, {
    clientHeight: { value: VIEW }, clientWidth: { value: 720 },
    scrollTop: {
      get: () => Math.min(at, furthest()),
      set: (to: number) => { positions.push(at = Math.max(0, Math.min(furthest(), Math.trunc(to)))) },
    },
  })
  Object.defineProperty(head, 'offsetHeight', { value: TITLE })
  view.getBoundingClientRect = box(0, VIEW)
  column.getBoundingClientRect = () => box(-view.scrollTop, words() + SPACE)()

  let tell = () => {}
  vi.stubGlobal('ResizeObserver', class {
    constructor(changed: () => void) { tell = changed }
    observe() {}
    disconnect() {}
  })
  const { result, rerender } = renderHook(({ session }) => useChatScroll(session), { initialProps: { session: null as ChatSession | null } })
  const { scrollContainerRef, headRef, lastMessageRef } = result.current
  scrollContainerRef.current = view
  headRef.current = head

  const say = (height: number) => {
    const row = column.appendChild(document.createElement('div'))
    heights.set(row, height)
    row.getBoundingClientRect = () => box(fromTop(row), heights.get(row)!)()
    lastMessageRef.current = row
  }
  say(earlier)
  rerender({ session: talk(message('1', 'assistant', stillArriving)) })
  positions.length = 0

  return {
    positions,
    get top() { return view.scrollTop },
    /** The writer sends a message of one line. The dots of the reply stand below it. Returns where the page moved. */
    send(id: string) {
      say(50)
      say(30)
      rerender({ session: talk(message('1', 'assistant'), message(`${id}?`, 'user'), message(id, 'assistant', true)) })
      tell()
      return positions.splice(0)
    },
    /** The last message is so long by now. */
    grow(height: number) {
      heights.set(lastMessageRef.current!, height)
      tell()
    },
    /** From the top of the view to the first line of the last message. */
    firstLine: () => fromTop(lastMessageRef.current!),
    /** The writer's hand on the wheel. */
    wheel(by: number) {
      view.dispatchEvent(new WheelEvent('wheel', { deltaY: by }))
      view.scrollTop += by
      result.current.handleScroll()
      positions.length = 0
    },
    wait: (ms: number) => { vi.advanceTimersByTime(ms) },
  }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('The one scroll for a reply', () => {
  it('does not move the page for a reply that fits', () => {
    /**
     * A page that moves while somebody reads it takes the words from under
     * their eyes. So it only moves when it has to.
     *
     * Input: a new conversation with room to spare, and a reply that grows to
     * 150 pixels, line by line.
     * Expected: the page never moves, and nothing is left running.
     */
    const page = conversation(20)
    page.send('reply')

    for (const height of [60, 90, 120, 150]) page.grow(height)
    page.wait(3000)

    expect(page.positions).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('moves once for a reply that grows past the bottom, and then lies still however long it gets', () => {
    /**
     * The page used to go down by a line for every line of the reply, so nobody
     * could read while the words came. Now it moves once, and brings the first
     * line of the reply to the top. The rest is written on a page that is still.
     *
     * Input: a long conversation, and a reply that grows by a line every 100 ms
     * until it is several views long.
     * Expected: one movement that only goes down and takes its time. It ends
     * with the first line just clear of the fade at the top. After that the
     * page has the same position until the end and asks for no further frame,
     * which would be work for nothing, on battery too.
     */
    const page = conversation(1000)
    page.send('reply')

    page.grow(60)
    expect(page.positions).toEqual([]) // it travels there, it does not jump
    for (let height = 90; height <= 420; height += 30) { page.wait(100); page.grow(height) }
    page.wait(100)

    expect(page.positions.length).toBeGreaterThan(30)
    expect(page.positions).toEqual([...page.positions].sort((a, b) => a - b))
    expect(page.firstLine()).toBe(FIRST_LINE)

    page.positions.length = 0
    for (let height = 450; height <= 1500; height += 30) { page.wait(100); page.grow(height) }
    expect(page.positions).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('leaves somebody alone who scrolled up to read', () => {
    /**
     * Only somebody who is watching the last line wants to go where the words
     * go. Somebody who went back to read an earlier message does not.
     *
     * Input: a reply is arriving, the writer scrolls up by 200 pixels, and the
     * reply grows to several views.
     * Expected: the page stays where the writer put it.
     */
    const page = conversation(1000)
    page.send('reply')
    page.wheel(-200)

    for (const height of [60, 200, 900]) { page.grow(height); page.wait(500) }

    expect(page.positions).toEqual([])
  })

  it('stops when the writer takes over halfway, and does not start again', () => {
    /**
     * A page that goes on by itself while somebody turns the wheel feels
     * broken. The writer's hand always wins.
     *
     * Input: the page is halfway its one scroll when the writer turns the wheel
     * back a little. The reply goes on growing.
     * Expected: the page stays where the writer left it, for the rest of this reply.
     */
    const page = conversation(1000)
    page.send('reply')
    page.grow(60)
    page.wait(replyScroll.travel_ms / 2)
    expect(page.positions.length).toBeGreaterThan(10)

    page.wheel(-10)
    for (const height of [90, 120, 900]) { page.grow(height); page.wait(500) }

    expect(page.positions).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('makes the same move at once when motion is turned off', () => {
    /**
     * Some people get unwell from movement on a screen and turn it off for the
     * whole computer. A page that travels is such a movement. They still want
     * to read the reply from its first line.
     *
     * Input: that setting, and a reply that grows past the bottom and goes on.
     * Expected: one single step, with the first line at the top, and no frame.
     */
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }))
    const page = conversation(1000)
    page.send('reply')

    page.grow(60)
    expect(vi.getTimerCount()).toBe(0)
    page.grow(900)

    expect(page.positions).toHaveLength(1)
    expect(page.firstLine()).toBe(FIRST_LINE)
  })

  it('does not jump back when the next message is sent below a short reply', () => {
    /**
     * After the one scroll there is empty paper below a short reply. Without
     * it the first line could not be at the top. The next message is written on
     * that paper, so nothing has to move. If the paper simply went away, the
     * page would be too short for where it is, and would jump up.
     *
     * Input: a reply of 90 pixels that made its one scroll. The writer sends
     * the next message.
     * Expected: the page does not move, and the dots of the next reply are in
     * view. That reply then has its own scroll.
     */
    const page = conversation(1000)
    page.send('reply')
    page.grow(90)
    page.wait(3000)
    const before = page.top
    page.positions.length = 0

    expect(page.send('next')).toEqual([])
    expect(page.top).toBe(before)
    expect(page.firstLine()).toBeGreaterThan(FIRST_LINE)
    expect(page.firstLine()).toBeLessThan(VIEW - 100)

    page.grow(900)
    page.wait(3000)
    expect(page.top).toBeGreaterThan(before)
    expect(page.firstLine()).toBe(FIRST_LINE)
  })

  it('opens at the first line of a reply that is still arriving and no longer fits', () => {
    /**
     * The writer can leave a conversation and come back while its reply is
     * still coming in. A conversation opens at its end, but the end of an
     * unfinished reply is no place to begin to read.
     *
     * Input: a reply that is already longer than the view, and goes on growing.
     * Expected: its first line is at the top, and stays there.
     */
    const page = conversation(600, true)
    expect(page.firstLine()).toBe(FIRST_LINE)

    page.grow(900)
    page.wait(3000)

    expect(page.positions).toEqual([])
  })
})
