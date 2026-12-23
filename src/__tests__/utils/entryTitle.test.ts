import { describe, it, expect } from 'vitest'
import { entryInWords, entryTitle } from '../../utils/entryTitle'
import { buildEntryIndexUserMessage } from '../../services/prompts/entryMetadata'
import { makeEntry } from '../fixtures/insight'

describe('What an entry is called', () => {
  const createdAt = new Date(2026, 11, 23, 9, 30).toISOString()

  it('uses the title, or the date when there is none', () => {
    /**
     * New entries start without a title, and many never get one. Lists,
     * conversations and error messages still need something to call them, and
     * the date is what the writer would recognise.
     *
     * Input: one entry titled "The long way home", one with an empty title.
     * Expected: that title; and "Wednesday 23 December 2026".
     */
    expect(entryTitle({ title: 'The long way home', createdAt })).toBe('The long way home')
    expect(entryTitle({ title: '', createdAt })).toBe('Wednesday 23 December 2026')
  })

  it('gives the model a name for an untitled entry', () => {
    /**
     * A prompt that says "Title:" followed by nothing invites the model to
     * invent one or remark on it.
     *
     * Input: the indexing prompt for an untitled entry.
     * Expected: its title line carries the date.
     */
    expect(buildEntryIndexUserMessage(makeEntry({ title: '', createdAt }))).toContain('Title: Wednesday 23 December 2026')
  })
})

describe('How a sentence speaks of an entry', () => {
  it('uses its title, or its day when it has none', () => {
    /**
     * A sentence such as "Talking about ..." needs words for an entry. Many
     * have no title, and an entry imported from a file named "2026-12-23.md"
     * gets that as its title. Nobody calls an entry by its file's name, so
     * both are spoken of by the day the entry is about: its own date, which
     * can differ from the one in the file's name.
     *
     * Input: entries on the left, read on Wednesday 23 December 2026 at noon.
     * Expected: the words on the right.
     */
    const now = new Date(2026, 11, 23, 12, 0)
    const on = (year: number, month: number, day: number, title = '') =>
      entryInWords({ title, createdAt: new Date(year, month - 1, day, 23, 30).toISOString() }, now)

    expect(on(2026, 12, 23, 'The long way home')).toBe('“The long way home”')
    expect(on(2026, 12, 23, '1984')).toBe('“1984”')
    expect(on(2026, 12, 23)).toBe('today’s entry')
    expect(on(2026, 12, 22)).toBe('yesterday’s entry')
    expect(on(2026, 12, 17)).toBe('Thursday’s entry')
    expect(on(2026, 12, 16)).toBe('the entry of 16 December')
    expect(on(2025, 12, 16)).toBe('the entry of 16 December 2025')
    expect(on(2026, 12, 22, '2026-12-23')).toBe('yesterday’s entry')
    expect(on(2026, 12, 23, '2026-12-23 09.30')).toBe('today’s entry')
    expect(entryInWords({ title: '', createdAt: '' }, now)).toBe('an undated entry')
  })
})
