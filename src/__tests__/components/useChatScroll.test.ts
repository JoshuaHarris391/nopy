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
 * gets longer. Time is run by hand.
 */
function conversation(earlier: number) {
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
  let top = 0
  /** Every position the page has had. */
  const positions: number[] = []
  const box = (y: number, height: number) => () => ({ top: y, height }) as DOMRect
  Object.defineProperties(view, {
    clientHeight: { value: VIEW }, clientWidth: { value: 720 },
    scrollTop: {
      get: () => top,
      set: (to: number) => {
        const room = parseFloat(view.style.getPropertyValue('--room')) || 0
        top = Math.max(0, Math.min(Math.max(words() + SPACE - VIEW, room), Math.trunc(to)))
        positions.push(top)
      },
    },
  })
  Object.defineProperty(head, 'offsetHeight', { value: TITLE })
  view.getBoundingClientRect = box(0, VIEW)
  column.getBoundingClientRect = () => box(-top, words() + SPACE)()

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
    row.getBoundingClientRect = () => box(topOf(row) - top, heights.get(row)!)()
    lastMessageRef.current = row
  }
  say(earlier)
  rerender({ session: talk(message('1', 'assistant')) })
  positions.length = 0

  return {
    positions,
    get top() { return top },
    /** The writer sends a message of one line. The dots of the reply stand below it. */
    send(id: string) {
      say(50)
      say(30)
      rerender({ session: talk(message('1', 'assistant'), message(`${id}?`, 'user'), message(id, 'assistant', true)) })
      result.current.snapToBottom()
      vi.advanceTimersByTime(20)
      tell()
      positions.length = 0
    },
    /** The last message is so long by now. */
    grow(height: number) {
      heights.set(lastMessageRef.current!, height)
      tell()
    },
    /** From the top of the view to the first line of the last message. */
    firstLine: () => topOf(lastMessageRef.current!) - top,
    /** The writer's hand on the wheel. */
    wheel(by: number) {
      view.dispatchEvent(new WheelEvent('wheel', { deltaY: by }))
      view.scrollTop = top + by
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
})
