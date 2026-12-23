import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { ChatMessage } from '../../components/chat/ChatMessage'
import { SETTLE_MS } from '../../components/chat/inkMotion'
import { MOST_WORDS_PER_SECOND } from '../../components/chat/inkPace'
import { wordAnimation } from '../../config/wordAnimation'
import type { ChatMessage as Message } from '../../types/chat'
import { renderMarkdown } from '../../utils/renderMarkdown'

/**
 * A reply comes from the provider in pieces of any size, cut anywhere. The page
 * does not show the pieces: it shows whole words, one after another at its own
 * pace, and each fades in like ink. `arrive` gives the page everything that has
 * arrived so far, as the store does, and `pass` lets time go by. The clock is
 * a pretend one, so nothing here depends on how fast the computer is.
 */
const reply = (content: string, more: Partial<Message> = {}): Message =>
  ({ id: 'r', role: 'assistant', content, timestamp: '2026-12-23T09:00:00.000Z', streaming: true, ...more })

function openReply(start = '') {
  const page = render(<ChatMessage message={reply(start)} />)
  const draw = (message: Message, answered = false) => page.rerender(<ChatMessage message={message} answered={answered} />)
  return {
    arrive: (text: string) => draw(reply(text)),
    end: (text: string) => draw(reply(text, { streaming: false })),
    fail: (text: string) => draw(reply(text, { streaming: false, unfinished: 'failed', error: 'The line went dead.' })),
    answer: (text: string) => draw(reply(text, { streaming: false }), true),
  }
}
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const words = () => document.querySelector<HTMLElement>('.chat-message-content > span')!
/** The words on the page, in order. A line break or a new paragraph ends a word too. */
const seen = (el: Element = words()) => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('p, li, br, h2, blockquote').forEach((block) => { block.before(' '); block.after(' ') })
  return copy.textContent!.split(/\s+/).filter(Boolean)
}
const fading = () => [...words().querySelectorAll('.ink')].map((el) => el.textContent!.trim())
const finished = (text: string) => {
  const el = document.createElement('div')
  el.innerHTML = renderMarkdown(text)
  return el
}
const WORDS_PER_SECOND = wordAnimation.pace.words_per_second
const numbered = (count: number) => Array.from({ length: count }, (_, i) => `word${i}`).join(' ')

const realMatchMedia = window.matchMedia
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.matchMedia = realMatchMedia
})

describe('What of a reply is on the page', () => {
  const text = [
    'You were **quietly braced** all day.', '', 'Two things:', '- the *second bridge* here', '- [how long it lasted](https://example.com/a) then', '',
    '> only noticed it', '> when it stopped', '', '## And now', 'What `comes next` for you?',
  ].join('\n')

  it('is always a beginning of it, in whole words and without marks', () => {
    /**
     * A piece can end inside a word, or between the asterisks that make a word
     * bold. Shown as it came, the writer would see half words, and marks that
     * turn into something else.
     * Input: one reply with bold, a list, a link, a quotation, a heading and
     * code, arriving one character at a time, so cut at every possible place.
     * Expected: at every step the page holds the first words of the finished
     * reply, never fewer than before. In the end it is exactly the finished
     * reply, with nothing left over from the fading.
     */
    const { arrive, end } = openReply()
    const all = seen(finished(text))
    let before = 0
    for (let i = 1; i <= text.length; i++) {
      arrive(text.slice(0, i))
      pass(60)
      const now = seen()
      expect(now, `after ${JSON.stringify(text.slice(0, i))}`).toEqual(all.slice(0, now.length))
      expect(now.length).toBeGreaterThanOrEqual(before)
      before = now.length
    }
    end(text)
    pass(5000)
    expect(words().innerHTML).toBe(finished(text).innerHTML)
    expect(document.querySelector('template, .typing-dots')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('waits inside formatting that is not closed, but not for ever', () => {
    /**
     * An asterisk can start italics or be an asterisk. The words after it wait
     * until that is clear: when it is closed, when the paragraph ends, or
     * after about 40 words. Otherwise one lone asterisk would hold back the
     * rest of a reply.
     * Input: a reply that stops inside italics, and one with a lone asterisk.
     * Expected: the words inside wait and then come up in italics; the lone
     * asterisk is shown as typed once its paragraph is over.
     */
    const first = openReply()
    first.arrive('It was *a long ')
    pass(1000)
    expect(seen()).toEqual(['It', 'was'])
    first.arrive('It was *a long day* for ')
    pass(1000)
    expect(seen()).toEqual(['It', 'was', 'a', 'long', 'day', 'for'])
    expect(words().querySelector('em')).toHaveTextContent('a long day')
    cleanup()

    const second = openReply()
    second.arrive('A *footnote mark ')
    pass(1000)
    expect(seen()).toEqual(['A'])
    second.arrive('A *footnote mark here.\n\nNext ')
    pass(1000)
    expect(seen()).toEqual(['A', '*footnote', 'mark', 'here.', 'Next'])
  })

  it('never shows the asterisks of a whole sentence in italics', () => {
    /**
     * The companion likes to ask its question in italics, and such a sentence
     * can be long. If the page stops waiting for the closing asterisk too
     * early, the writer sees "*What would" and then sees it turn into italics.
     * Input: a sentence of 23 words in italics from a slow provider, two words
     * at a time, so that the page has always caught up.
     * Expected: no asterisk at any step, and the whole sentence in italics once
     * it has arrived.
     */
    const sentence = 'What would it be like to let that be enough for tonight, without having to earn it first or explain it to anyone?'
    const pieces = `So. *${sentence}* Take `.match(/\S+ \S+ ?/g)!
    const { arrive } = openReply()
    pieces.forEach((_, i) => {
      arrive(pieces.slice(0, i + 1).join(''))
      pass(300)
      expect(words()).not.toHaveTextContent('*')
    })
    pass(2000)
    expect(words().querySelector('em')).toHaveTextContent(sentence)
  })

  it('shows a table at its full width from its first word', () => {
    /**
     * Every cell decides how wide a table's columns are, so words already on
     * the page would move sideways as others came in.
     * Input: a table that arrives in two pieces, with words after it.
     * Expected: nothing of it until all of it has arrived. Then the cells that
     * are not due yet are there but cannot be seen, which keeps the width.
     */
    const { arrive } = openReply()
    const table = 'The week:\n\n| Day | Note |\n|---|---|\n| Monday | A hard one |\n'
    arrive(table)
    pass(1000)
    expect(seen()).toEqual(['The', 'week:'])
    arrive(`${table}\nThen `)
    pass(1000 / WORDS_PER_SECOND)
    expect(words().querySelectorAll('tr')).toHaveLength(2)
    expect(words().querySelector('.ink-later-row')).toHaveTextContent('Monday')
    pass(1000)
    expect(words().querySelector('[class*=later]')).toBeNull()
  })
})

describe('When the words of a reply appear', () => {
  it('a burst comes out at a steady pace, one word after another', () => {
    /**
     * Providers send words in bursts. The page has a pace of its own, so that
     * a burst is not seen.
     * Input: 30 words at once.
     * Expected: the dots until the first word, then half of the words after
     * half of the time, and all of them when that time is over.
     */
    const { arrive } = openReply()
    expect(document.querySelector('.typing-dots')).toBeInTheDocument()
    expect(seen()).toEqual([])
    arrive(`${numbered(30)} `)
    pass(15 * 1000 / WORDS_PER_SECOND)
    expect(seen().length).toBeGreaterThanOrEqual(14)
    expect(seen().length).toBeLessThanOrEqual(18)
    pass(16 * 1000 / WORDS_PER_SECOND)
    expect(seen()).toHaveLength(30)
  })

  it('a fast provider does not make the page hurry', () => {
    /**
     * The page once kept up with the provider, and a fast one sends several
     * lines in a second. However softly each word faded in, what the writer
     * saw was text streaming past under the fade.
     * Input: 40 words at once, and then 1,000 words at once.
     * Expected: in the first second the long reply comes up as slowly as the
     * short one. Later it may go a little faster, and in no second by more
     * than the most that is allowed.
     */
    const shownAfterOneSecond = [40, 1000].map((count) => {
      const { end } = openReply()
      end(numbered(count))
      pass(1000)
      const shown = seen().length
      if (count === 40) cleanup()
      return shown
    })
    expect(shownAfterOneSecond[0]).toBeLessThanOrEqual(WORDS_PER_SECOND + 1)
    expect(shownAfterOneSecond[1] - shownAfterOneSecond[0]).toBeLessThanOrEqual(3)

    let before = shownAfterOneSecond[1]
    for (let second = 2; before < 1000; second++) {
      pass(1000)
      expect(seen().length - before, `in second ${second}`).toBeLessThanOrEqual(MOST_WORDS_PER_SECOND + 1)
      expect(seen().length).toBeGreaterThan(before)
      before = seen().length
    }
  }, 20_000) // Two seconds of work on a laptop, and up to seven on GitHub's machines. The usual limit is five.

  it('each word comes in from the right, its own way', () => {
    /**
     * Words that all move alike look like one block sliding in. Each gets a
     * direction, a distance and a tilt at random, within what wordAnimation.ts
     * says, and index.css moves it from there to its place. The next word draws the reply again, and that must
     * not send a word that is on its way somewhere else.
     * Input: ten words at once, looked at while they come in, and again after
     * an eleventh.
     * Expected: every word starts to the right of its place, by at most the
     * distance chosen there. No two come the same way, and each keeps its way.
     */
    const { arrive } = openReply()
    const ways = () => [...words().querySelectorAll<HTMLElement>('.ink')].map(({ style }) =>
      ['--from-x', '--from-y', '--tilt'].map((name) => style.getPropertyValue(name)).join(' '))
    arrive(`${numbered(10)} `)
    pass(1000)
    const before = ways()
    expect(before).toHaveLength(10)
    expect(new Set(before).size).toBe(10)
    for (const way of before) {
      expect(parseFloat(way)).toBeGreaterThan(0)
      expect(parseFloat(way)).toBeLessThanOrEqual(wordAnimation.direction.distance_em)
    }
    arrive(`${numbered(11)} `)
    pass(100)
    expect(ways().slice(0, 10)).toEqual(before)
  })

  it('a word fades in once and is then left alone', () => {
    /**
     * Each new word draws the reply again. If that made the other words again
     * too, their fade would start over and the page would flicker.
     * Input: "One " and, while it fades in, "two ". Later "three ".
     * Expected: "One" keeps its own element while it fades. When it has faded
     * in it is ordinary text, and it does not fade again when "three" comes.
     */
    const { arrive } = openReply()
    arrive('One ')
    pass(100)
    const one = words().querySelector('.ink')!
    arrive('One two ')
    pass(100)
    expect(fading()).toEqual(['One', 'two'])
    expect(words().querySelector('.ink')).toBe(one)
    pass(SETTLE_MS)
    expect(fading()).toEqual([])
    arrive('One two three ')
    pass(100)
    expect(fading()).toEqual(['three'])
    expect(seen()).toEqual(['One', 'two', 'three'])
  })

  it('floats in on a copy, except a word that a line can break inside', () => {
    /**
     * A word keeps its place, unseen, while a copy of it floats there. That way
     * no other word moves. The copy is always on one line, so it would not fit
     * on "here—and" when a line ends after the dash.
     * Input: a reply with a word like that, in the middle of coming up.
     * Expected: the others have a copy. That one fades in by itself. The words
     * of the page are there once, because the copies are only drawn.
     */
    const { arrive } = openReply()
    arrive('Stay here—and rest. ')
    pass(500)
    expect(fading()).toEqual(['Stay', 'here—and', 'rest.'])
    expect([...words().querySelectorAll<HTMLElement>('[data-word]')].map((el) => el.dataset.word)).toEqual(['Stay', 'rest.'])
    expect(seen()).toEqual(['Stay', 'here—and', 'rest.'])
  })

  it('what was due while the window was hidden is simply there', () => {
    /**
     * A hidden window is not drawn. Coming back to it, the writer should not
     * have to watch what would have appeared in the meantime.
     * Input: 50 words that take two seconds, and a window that is not drawn
     * for ten. A browser does not run animation frames then.
     * Expected: at the first frame all 50 are there and none fades.
     */
    const { arrive } = openReply()
    arrive(`${numbered(50)} `)
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 10_000)
    pass(20)
    vi.restoreAllMocks()
    expect(seen()).toHaveLength(50)
    expect(fading()).toEqual([])
  })
})

describe('When everything that arrived is there at once', () => {
  const long = numbered(200)

  it.each([
    ['the reply fails', (page: ReturnType<typeof openReply>) => page.fail(long)],
    ['the writer goes on with the conversation', (page: ReturnType<typeof openReply>) => page.answer(long)],
  ])('because %s', (_, happens) => {
    /**
     * The slow pace is for a reply that is being read as it is written. When it
     * breaks off, or the writer has moved on, words that still trickle in
     * would only be in the way.
     * Input: 200 words, of which a few have appeared when it happens.
     * Expected: all 200 at once, none of them fading, and nothing that
     * would still run.
     */
    const page = openReply()
    page.arrive(long)
    pass(300)
    expect(seen().length).toBeLessThan(20)
    happens(page)
    expect(seen()).toHaveLength(200)
    expect(fading()).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('because the writer comes back to it', () => {
    /**
     * Opening a conversation never plays anything, also when a reply is still
     * arriving in it.
     * Input: a page that opens when "One two " has arrived. Then "three ".
     * Expected: the first two are there without dots or a fade. Only the word
     * that arrived afterwards fades in.
     */
    const { arrive } = openReply('One two ')
    expect(seen()).toEqual(['One', 'two'])
    expect(fading()).toEqual([])
    expect(document.querySelector('.typing-dots')).toBeNull()
    arrive('One two three ')
    pass(50)
    expect(fading()).toEqual(['three'])
  })

  it('because motion is turned off', () => {
    /**
     * Some people get unwell from movement on a screen and turn it off for
     * the whole computer. For them words appear as they arrive.
     * Input: that setting, and a burst of 200 words that ends inside the next.
     * Expected: the 200 are there straight away, without a fade, and the half
     * word is not.
     */
    window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: query.includes('reduced-motion') })) as typeof window.matchMedia
    const { arrive } = openReply()
    arrive(`${long} wor`)
    expect(seen()).toHaveLength(200)
    expect(fading()).toEqual([])
  })
})
