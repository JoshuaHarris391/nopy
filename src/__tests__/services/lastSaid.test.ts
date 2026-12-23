import { describe, it, expect } from 'vitest'
import { lastSaid } from '../../services/lastSaid'
import type { ChatMessage, ChatSession } from '../../types/chat'

const message = (role: ChatMessage['role'], content: string, timestamp: string): ChatMessage => ({ id: timestamp, role, content, timestamp })
const talk = (messages: ChatMessage[], about: Partial<ChatSession> = {}) => ({ messages, ...about }) as ChatSession

describe('What the writer last said', () => {
  it.each([
    ['one line', 'Six hours again. Better than four.', 'Six hours again. Better than four.'],
    ['lines and a list', '# Today\n\nI did:\n- the *drawer*\n- **the call**', 'Today I did: the drawer the call'],
    ['a tag in the middle', 'Is this <img src="x" alt="bad"> yours?', 'Is this yours?'],
    ['signs that are not a tag', 'I <3 her, and if a < b and c > d it still holds', 'I <3 her, and if a < b and c > d it still holds'],
    ['nothing but a tag', '<sigh>', '<sigh>'],
  ])('is one line of plain words: %s', (_kind, said, line) => {
    /**
     * The list of conversations shows, under each name, what the writer said
     * last. A message can have paragraphs, Markdown marks and HTML tags in it.
     * One line has no room for those, but no words may get lost: someone who
     * wrote "<3" meant it.
     *
     * Input: a message. Expected: the line beside it.
     */
    expect(lastSaid(talk([message('user', said, '2026-12-23T09:00:00.000Z')]))!.text).toBe(line)
  })

  it('is cut at a word when it is long', () => {
    /**
     * The saved list is read whole each time nopy starts, so it holds one line
     * of each conversation and not a page.
     *
     * Input: a message of 100 words. Expected: at most 160 characters and an
     * ellipsis, without half a word.
     */
    const { text } = lastSaid(talk([message('user', 'waiting '.repeat(100), '2026-12-23T09:00:00.000Z')]))!
    expect(text.length).toBeLessThanOrEqual(161)
    expect(text).toMatch(/waiting…$/)
  })

  it('is never what the companion said, or what nopy wrote', () => {
    /**
     * "Talk it through" on an entry sends an opening message for the writer.
     * They did not write it, so it must not stand there as theirs. But someone
     * can type the same words in a conversation about nothing in particular,
     * and then they are their own.
     *
     * Input: the opening message and a reply; the same after an answer from
     * the writer; the same words in a conversation about no entry.
     * Expected: nothing; the answer, with its own time; the typed words.
     */
    const opening = [message('user', 'Let\'s talk about "Monday"', '2026-12-21T09:00:00.000Z'), message('assistant', 'Go on.', '2026-12-21T09:01:00.000Z')]
    const answer = message('user', 'It was long.', '2026-12-22T09:00:00.000Z')
    const reply = message('assistant', 'How long?', '2026-12-23T09:00:00.000Z')
    expect(lastSaid(talk(opening, { entryId: 'mon' }))).toBeNull()
    expect(lastSaid(talk([...opening, answer, reply], { entryId: 'mon' }))).toEqual({ text: 'It was long.', at: answer.timestamp })
    expect(lastSaid(talk(opening))!.text).toBe('Let\'s talk about "Monday"')
  })
})
