import type { ChatSession, ChatSessionMeta, LastSaid } from '../types/chat'
import { plainText } from '../utils/plainText'
import { isOpeningByNopy } from './conversationLinks'

/** About one line, and more than the widest window shows of it. */
const MAX_LENGTH = 160

/**
 * An HTML tag, with or without `name="value"` pairs. Anything less certain,
 * such as "<3" or "if a < b and c > d", is left as it was written.
 */
const TAG = /<\/?[a-z][\w-]*(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))*\s*\/?>/gi

/** A message as one line of plain words, cut at a word when it is long. */
function inOneLine(message: string): string {
  // A message that is nothing but a tag, such as "<sigh>", is still what was said.
  const said = message.replace(TAG, '').trim() || message
  // First with its line breaks, which is how plainText knows a heading or a list.
  return plainText(plainText(said, MAX_LENGTH * 3).replace(/\s+/g, ' '), MAX_LENGTH)
}

/**
 * What the writer last said in a conversation and when, for the list. Null when
 * they have said nothing: the opening message about an entry is nopy's.
 */
export function lastSaid(session: ChatSession): LastSaid | null {
  const opening = isOpeningByNopy(session) ? session.messages[0] : null
  const last = session.messages.findLast((m) => m.role === 'user' && m !== opening && m.content.trim() !== '')
  return last ? { text: inOneLine(last.content), at: last.timestamp } : null
}

/** When the writer last wrote in a conversation. A reply does not count, however late it arrives. */
export function lastWrittenAt({ lastSaid, updatedAt }: ChatSessionMeta): string {
  return lastSaid?.at || updatedAt
}

/** The conversations that have words in them, the one the writer last wrote in first. */
export function writtenConversations(sessions: ChatSessionMeta[]): ChatSessionMeta[] {
  return sessions
    .filter((s) => s.status === 'active' && s.messageCount > 0)
    .sort((a, b) => lastWrittenAt(b).localeCompare(lastWrittenAt(a)))
}
