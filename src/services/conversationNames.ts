import type { ChatSession } from '../types/chat'
import type { JournalEntry } from '../types/journal'
import { isOnlyTags } from '../utils/conversationTitle'
import { entryTitle, hasOwnTitle } from '../utils/entryTitle'
import { plainText } from '../utils/plainText'
import { titleFromFirstMessage } from './conversationLinks'

/** About as much as the list shows of a name. */
const NAME_LENGTH = 40

/** The name of the entry a conversation is about. An entry that only has its file's name goes by its date. */
function entryName(session: ChatSession, entries: JournalEntry[]): string | null {
  const entry = entries.find((e) => e.id === session.entryId)
  const title = entry?.title ?? session.entryContext?.title ?? titleFromFirstMessage(session)
  if (title === null) return null
  if (hasOwnTitle(title)) return title
  const createdAt = entry?.createdAt ?? session.entryContext?.date ?? `${title.trim().slice(0, 10)}T00:00`
  return entryTitle({ title: '', createdAt })
}

/**
 * What to call a conversation that no model could name: the writer's own first
 * words, or the entry it is about. The opening message nopy writes is not the
 * writer's. Null when there is neither.
 */
export function nameFromConversation(session: ChatSession, entries: JournalEntry[]): string | null {
  const opening = titleFromFirstMessage(session) === null ? null : session.messages[0]
  const said = session.messages
    .filter((m) => m.role === 'user' && m !== opening)
    .map((m) => plainText(m.content, NAME_LENGTH).replace(/\s+/g, ' '))
  return [...said, entryName(session, entries)].find((name) => name && !isOnlyTags(name)) ?? null
}
