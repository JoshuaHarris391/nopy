import { format, isValid, parse } from 'date-fns'
import type { PromptPart } from '../../services/contextAssembler'
import { entryInWords, entryTitle, hasOwnTitle } from '../../utils/entryTitle'

/** What the next message carries besides itself, as the code that builds the prompt reports it. */
export interface Reading {
  /** The entry the conversation is about, if it is about one. */
  entry: 'read' | 'deleted' | null
  /** The chosen items, in the prompt's order. */
  parts: PromptPart[]
  /** How many entries the recent entries item lists. */
  recent: number
  /** How many of the oldest messages on the page have no room. Null when there is no conversation yet. */
  older: number | null
}

/** "a", "a and b", "a, b and c" */
function inARow(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

/** "the first message", "the first 4 messages" */
const firstMessages = (count: number) => (count === 1 ? 'the first message' : `the first ${count} messages`)

/** Items in words, in one fixed order, whatever the order they are sent in. */
function inWords(parts: PromptPart[], recent: number): string[] {
  const has = (kind: PromptPart['kind']) => parts.some((p) => p.kind === kind)
  const notes = parts.filter((p) => p.kind === 'note').length
  return [
    has('profile') && 'your profile',
    notes > 0 && (notes === 1 ? '1 note' : `${notes} notes`),
    // Only a summary of each is sent, and only entries with insights have one.
    has('index') && (recent === 1 ? 'a summary of 1 entry' : `summaries of ${recent} entries`),
  ].filter((words) => words !== false)
}

/** The line under the message box: what is read, and what there is no room for. */
export function readingSentence({ entry, parts, recent, older }: Reading): { reads: string; noRoom: string | null } {
  const read = [...(entry === 'read' ? ['this entry'] : []), ...inWords(parts.filter((p) => p.fits), recent)]
  const noRoom = [...inWords(parts.filter((p) => !p.fits), recent), ...(older ? [firstMessages(older)] : [])]
  const reads = read.length > 0 ? `Also reads ${inARow(read)}` : older === null ? 'Reads only what you write' : 'Reads only this conversation'
  return {
    reads: entry === 'deleted' ? `This entry was deleted, so it isn’t read. ${reads}` : reads,
    noRoom: noRoom.length > 0 ? `no room for ${inARow(noRoom)}` : null,
  }
}

/** How much of the conversation itself is sent. */
export function conversationInWords(older: number): string {
  return older === 0 ? 'Everything said here' : `All but ${firstMessages(older)}`
}

/** Which entries the recent entries item lists. Those without insights are passed over. */
export function recentInWords(recent: number): { which: string; what: string } {
  return recent === 1
    ? { which: 'A summary of the last one with insights', what: 'With its date, title, mood and tags' }
    : { which: `Summaries of the last ${recent} with insights`, what: 'With their dates, titles, moods and tags' }
}

/** An entry's name standing alone: its title without the quotes, or "Today’s entry". */
export function entryName(title: string, date: string | undefined): string {
  const words = entryInWords({ title, createdAt: date ?? '' }, new Date())
  return words.startsWith('“') ? title.trim() : words[0].toUpperCase() + words.slice(1)
}

/** The title a deleted entry had, or null when the conversation only knows its date. */
export function deletedTitle(title: string | null): string | null {
  if (!title || !hasOwnTitle(title)) return null
  // What nopy calls an entry that has no title: see entryTitle.
  const day = parse(title, 'EEEE d MMMM yyyy', new Date())
  const isDay = isValid(day) && format(day, 'EEEE d MMMM yyyy') === title
  return isDay || title === entryTitle({ title: '', createdAt: '' }) ? null : title.trim()
}
