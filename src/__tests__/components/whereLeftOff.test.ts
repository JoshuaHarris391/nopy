import { describe, it, expect } from 'vitest'
import { lastQuestion, lastWords } from '../../components/chat/whereLeftOff'
import type { ChatMessage, ChatSession } from '../../types/chat'

describe('The last thing the companion asked', () => {
  it.each([
    ['one question', 'That sounds heavy. Do you know what you were waiting for?', 'Do you know what you were waiting for?'],
    ['several questions', 'Was it the noise? Or the hour?\n\nTake your time.', 'Or the hour?'],
    ['no question', 'I am glad. It had somewhere to go.', 'It had somewhere to go.'],
    ['a question in a list, with marks', 'Pick one:\n\n1. What *stung*?\n2. **Who** was there?\n3. Neither.', 'Who was there?'],
    ['a question someone quotes', 'She said "why?" and left. You stayed.', 'You stayed.'],
    ['a title with a full stop', 'I see. What did Dr. Patel say?', 'What did Dr. Patel say?'],
    ['a reply cut short', 'That is a lot. What would', 'What would'],
  ])('is found in a reply with %s', (_kind, reply, expected) => {
    /**
     * The companion's page greets the writer with the question they left
     * open. A reply is Markdown and can hold lists, emphasis and quotations.
     * The card shows one plain sentence: the last question, or the last
     * sentence when nothing was asked.
     */
    expect(lastQuestion(reply)).toBe(expected)
  })

  it('is cut at a word when it is long', () => {
    /**
     * One question can run on for a paragraph, and the card is a greeting.
     * Input: a question of 60 words. Expected: at most 160 characters and an
     * ellipsis, without half a word.
     */
    const words = lastQuestion(`${'waiting '.repeat(60)}still?`)
    expect(words.length).toBeLessThanOrEqual(161)
    expect(words).toMatch(/waiting…$/)
  })
})

describe('Where a conversation stopped', () => {
  const message = (role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage =>
    ({ id: content, role, content, timestamp: '2026-12-23T09:00:00.000Z', ...extra })
  const stoppedAt = (...messages: ChatMessage[]) => lastWords({ messages } as ChatSession)

  it('is what the writer said when no reply came', () => {
    /**
     * A reply can fail, or still be on its way when the writer looks. The last
     * words are then their own, and must not be shown as the companion's.
     *
     * Input: a question with an answer; then another with a failed reply of no
     * words; then with a reply that is still arriving.
     * Expected: the companion's words first, and the writer's after that.
     */
    const before = [message('user', 'I am tired.'), message('assistant', 'Since when?')]
    const mine = message('user', 'Since the *move*.')
    expect(stoppedAt(...before)).toEqual({ from: 'companion', text: 'Since when?' })
    expect(stoppedAt(...before, mine, message('assistant', '', { unfinished: 'failed' }))).toEqual({ from: 'writer', text: 'Since the move.' })
    expect(stoppedAt(...before, mine, message('assistant', 'And wh', { streaming: true }))).toEqual({ from: 'writer', text: 'Since the move.' })
  })
})
