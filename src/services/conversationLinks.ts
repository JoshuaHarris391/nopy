import type { ChatEntryContext, ChatSession, ChatSessionMeta } from '../types/chat'
import type { JournalEntry } from '../types/journal'
import { entryInWords, entryTitle } from '../utils/entryTitle'

/**
 * How a conversation and the journal entry it is about find each other.
 * Pure functions; chatStore holds the state and does the saving.
 */

/** The conversation's copy of an entry, as it reads now. */
export function contextFromEntry(entry: JournalEntry): ChatEntryContext {
  return { id: entry.id, title: entryTitle(entry), content: entry.content, date: entry.createdAt }
}

/** The address of a conversation's own page. */
export function conversationPath(id: string): string {
  return `/chat/${encodeURIComponent(id)}`
}

/** The first message of a conversation started from an entry. */
export function talkAboutMessage(title: string): string {
  return `Let's talk about "${title}"`
}

/**
 * The copy of its entry that a conversation's next message carries. The journal
 * has the last word. A conversation that was never matched to an entry keeps
 * the copy it has, or needs its file read (`readFile`).
 */
export function currentEntryContext(session: ChatSession, entries: JournalEntry[]): {
  context: ChatEntryContext | null
  ref: string | null
  readFile?: boolean
} {
  const context = session.entryContext ?? null
  const ref = session.entryContextRef ?? null
  if (session.entryId) {
    const entry = entries.find((e) => e.id === session.entryId)
    // Deleting an entry takes its words out of its conversations.
    if (!entry) return { context: null, ref: null }
    const now = contextFromEntry(entry)
    const same = !!context && context.id === now.id && context.title === now.title && context.content === now.content && context.date === now.date
    return { context: same ? context : now, ref: entry.sourceFilename ?? ref }
  }
  return { context, ref, readFile: !context && !!ref }
}

/** The title in a first message written by talkAboutMessage, or null. */
export function titleFromFirstMessage(session: Pick<ChatSession, 'messages'>): string | null {
  const first = session.messages[0]
  if (first?.role !== 'user') return null
  return first.content.match(/^Let's talk about "([\s\S]*)"$/)?.[1] ?? null
}

/**
 * Whether a conversation's first message is the one nopy wrote for the writer.
 * Someone can type the same words in a conversation that is about no entry, and
 * then they are the writer's own.
 */
export function isOpeningByNopy(session: ChatSession): boolean {
  const aboutEntry = !!(session.entryId || session.entryContext || session.entryContextRef)
  return aboutEntry && titleFromFirstMessage(session) !== null
}

/** The entry a conversation is about, as words to follow "about", and its address when it can be opened. */
export function aboutEntry(
  session: Pick<ChatSession, 'entryId' | 'entryContext' | 'entryContextRef' | 'messages'>, entries: JournalEntry[], loaded: boolean,
): { words: string; to?: string } | null {
  if (session.entryId) {
    const entry = entries.find((e) => e.id === session.entryId)
    if (entry) return { words: entryInWords(entry, new Date()), to: `/journal/${entry.id}` }
    return loaded ? { words: 'an entry that was deleted' } : null
  }
  // An older conversation, whose entry nopy could not find in the journal.
  const { entryContext, entryContextRef } = session
  if (entryContext?.date) return { words: entryInWords({ title: entryContext.title, createdAt: entryContext.date }, new Date()) }
  const name = entryContext?.title || (entryContextRef && titleFromFirstMessage(session))
  return name ? { words: `“${name}”` } : null
}

/** The most recently updated active conversation about an entry, or null. */
export function conversationForEntry(sessions: ChatSessionMeta[], entryId: string): ChatSessionMeta | null {
  let latest: ChatSessionMeta | null = null
  for (const s of sessions) {
    if (s.entryId !== entryId || s.status !== 'active') continue
    if (!latest || s.updatedAt > latest.updatedAt) latest = s
  }
  return latest
}

/**
 * Find the entry a conversation saved before `entryId` existed was about: by
 * file name, then by title when exactly one entry has it. chat.ndjson never
 * held the title, but the first message quotes it. Two entries with the same
 * title give null, because a guess could open the wrong entry's conversation.
 */
export function matchEntry(session: ChatSession, entries: JournalEntry[]): JournalEntry | null {
  if (!session.entryContext && !session.entryContextRef) return null
  const byFile = session.entryContextRef
    ? entries.find((e) => e.sourceFilename === session.entryContextRef)
    : undefined
  if (byFile) return byFile
  const title = session.entryContext?.title ?? titleFromFirstMessage(session)
  if (!title) return null
  const byTitle = entries.filter((e) => e.title === title)
  return byTitle.length === 1 ? byTitle[0] : null
}
