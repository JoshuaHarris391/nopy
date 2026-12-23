import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useChatScroll } from '../../components/chat/useChatScroll'
import type { ChatSession } from '../../types/chat'

const talk = { id: 'a', messages: [{ id: 'm', role: 'assistant', content: 'It was', timestamp: '' }] } as unknown as ChatSession

/** A page 900 tall in a window of 400. Like a browser, it keeps only whole pixels and stops at its end. */
function page() {
  let top = 0
  return {
    scrollHeight: 900,
    clientHeight: 400,
    firstElementChild: document.createElement('div'),
    get scrollTop() { return top },
    set scrollTop(to: number) { top = Math.max(0, Math.min(this.scrollHeight - 400, Math.trunc(to))) },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('Following a reply', () => {
  it('reaches the end of it, and then rests', () => {
    /**
     * While a reply arrives, the page glides after it: in every frame it goes
     * a part of the way that is left. Near the end that part is less than a
     * pixel, and a browser drops fractions of a pixel. The page then stopped a
     * few pixels short and went on trying, 60 times a second, for as long as
     * the conversation was open. That is work for nothing, on battery too.
     *
     * Input: a page at its end, and words in the reply that make it 100 pixels
     * longer. The browser tells the page about that through a ResizeObserver,
     * which is played by hand here. So are the frames, at most 200 of them.
     * Expected: the page is at its end, and it asks for no further frame.
     */
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
    let grew = () => {}
    vi.stubGlobal('ResizeObserver', class {
      observed: Element[] = []
      constructor(tell: (changes: { target: Element }[]) => void) {
        grew = () => tell([{ target: this.observed.at(-1)! }])
      }
      observe(el: Element) { this.observed.push(el) }
      disconnect() {}
    })
    const el = page()
    const { result, rerender } = renderHook(({ session }) => useChatScroll(session), { initialProps: { session: null as ChatSession | null } })
    result.current.scrollContainerRef.current = el as unknown as HTMLDivElement
    rerender({ session: talk })
    expect(el.scrollTop).toBe(500)

    el.scrollHeight = 1000
    grew()
    expect(el.scrollTop).toBe(500) // it glides there, it does not jump
    let count = 0
    while (frames.length > 0 && count < 200) { frames.shift()!(0); count++ }

    expect(el.scrollTop).toBe(600)
    expect(frames).toHaveLength(0)
    expect(count).toBeLessThan(200)
  })
})
