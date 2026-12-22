import { describe, it, expect } from 'vitest'
import { entryTitle } from '../../utils/entryTitle'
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
