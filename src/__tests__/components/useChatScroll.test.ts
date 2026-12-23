import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useChatScroll } from '../../components/chat/useChatScroll'
import type { ChatSession } from '../../types/chat'

const talk = (words: string) =>
  ({ id: 'a', messages: [{ id: 'm', role: 'assistant', content: words, timestamp: '' }] }) as unknown as ChatSession

/** A page 1,000 tall in a window of 400. Like a browser, it keeps only whole pixels and stops at its end. */
function page(top: number) {
  return {
    scrollHeight: 1000,
    clientHeight: 400,
    get scrollTop() { return top },
    set scrollTop(to: number) { top = Math.max(0, Math.min(600, Math.trunc(to))) },
  } as HTMLDivElement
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
     * Input: a page 100 pixels from its end, and new words in the reply. Frames
     * are run by hand, at most 200 of them.
     * Expected: the page is at its end, and it asks for no further frame.
     */
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
    const { result, rerender } = renderHook(({ session }) => useChatScroll(session), { initialProps: { session: talk('It') } })
    frames.length = 0
    const el = page(500)
    result.current.scrollContainerRef.current = el

    rerender({ session: talk('It was') })
    let count = 0
    while (frames.length > 0 && count < 200) { frames.shift()!(0); count++ }

    expect(el.scrollTop).toBe(600)
    expect(frames).toHaveLength(0)
    expect(count).toBeLessThan(200)
  })
})
