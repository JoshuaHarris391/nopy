import { describe, it, expect } from 'vitest'
import { deletedTitle, readingSentence, type Reading } from '../../components/chat/readingWords'
import type { PromptPart } from '../../services/contextAssembler'

const profile: PromptPart = { kind: 'profile', id: 'profile', title: 'Profile', fits: true }
const recentEntries: PromptPart = { kind: 'index', id: 'index', title: 'Recent entries', fits: true }
const notes = (count: number): PromptPart[] =>
  Array.from({ length: count }, (_, i) => ({ kind: 'note', id: `note-${i}`, title: `Note ${i}`, fits: true }))
const tooLong = (...parts: PromptPart[]) => parts.map((p) => ({ ...p, fits: false }))

/** The whole line as it is read aloud. */
const line = (reading: Partial<Reading>) => {
  const { reads, noRoom } = readingSentence({ entry: null, parts: [], recent: 30, older: 0, ...reading })
  return noRoom ? `${reads} · ${noRoom}` : reads
}

describe('The line under the message box', () => {
  it('reads as a sentence, whatever is sent', () => {
    /**
     * The line tells the writer what the companion reads along with their
     * words. It is put together from parts, and that is how sentences with
     * "1 notes" or a stray comma come about. Things always stand in the same
     * order, so that a glance is enough to see that something has changed.
     *
     * Input: what goes with the next message.
     * Expected: the sentence after it.
     */
    const everything = [recentEntries, ...notes(3), profile]
    expect(line({ entry: 'read', parts: everything })).toBe('Also reads this entry, your profile, 3 notes and summaries of 30 entries')
    expect(line({ entry: 'read', parts: [profile, ...notes(1), recentEntries], recent: 1 })).toBe('Also reads this entry, your profile, 1 note and a summary of 1 entry')
    expect(line({ entry: 'read', parts: notes(2) })).toBe('Also reads this entry and 2 notes')
    expect(line({ parts: [profile] })).toBe('Also reads your profile')
    expect(line({})).toBe('Reads only this conversation')
  })

  it('says what there is no room for', () => {
    /**
     * A model can take only so much text. What does not fit is not sent, and
     * the writer would otherwise think the companion had read it.
     *
     * Input: chosen items that are too long, and older messages that do not fit.
     * Expected: they are named after what is read, and never as being read.
     */
    expect(line({ entry: 'read', parts: [...notes(2), ...tooLong(...notes(1))] })).toBe('Also reads this entry and 2 notes · no room for 1 note')
    expect(line({ parts: tooLong(...notes(1)), older: 4 })).toBe('Reads only this conversation · no room for 1 note and the first 4 messages')
    expect(line({ parts: tooLong(recentEntries, profile), older: 1 }))
      .toBe('Reads only this conversation · no room for your profile, summaries of 30 entries and the first message')
  })

  it('says that a deleted entry is not read', () => {
    /**
     * Deleting an entry takes its words out of its conversations. Someone who
     * deleted it wants to know that it is really gone from here too.
     *
     * Input: a conversation about a deleted entry, with a note and without.
     * Expected: that comes first, and the rest is a sentence of its own.
     */
    expect(line({ entry: 'deleted', parts: notes(1) })).toBe('This entry was deleted, so it isn’t read. Also reads 1 note')
    expect(line({ entry: 'deleted' })).toBe('This entry was deleted, so it isn’t read. Reads only this conversation')
  })

  it('knows a deleted entry by its title, never by a date', () => {
    /**
     * After an entry is deleted, the conversation has only what its opening
     * message called it. For an entry without a title that was its date, or
     * the date its file was named after, which is not a name anyone gave it.
     *
     * Input: what the opening message called the entry.
     * Expected: a real title is kept. For a date, or nothing, there is none.
     */
    expect(deletedTitle('The long way home')).toBe('The long way home')
    expect(deletedTitle('Wednesday 23 December 2026')).toBeNull()
    expect(deletedTitle('2026-12-23')).toBeNull()
    expect(deletedTitle('Undated entry')).toBeNull()
    expect(deletedTitle(null)).toBeNull()
  })
})
