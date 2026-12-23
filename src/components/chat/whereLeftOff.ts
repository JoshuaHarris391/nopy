import type { ChatSession, ChatSessionMeta } from '../../types/chat'
import { isOpeningByNopy } from '../../services/conversationLinks'
import { plainText } from '../../utils/plainText'

const MAX_LENGTH = 160

/** Conversations somebody has written in, the one last written in first. */
export function writtenConversations(sessions: ChatSessionMeta[]): ChatSessionMeta[] {
  return sessions
    .filter((s) => s.status === 'active' && s.messageCount > 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** A stop, any closing quotes or brackets, and a space, unless the sentence plainly goes on. */
const SENTENCE_END = /([.!?…]["'”’»)\]]*) (?!\p{Ll})/gu
/** "Dr. Patel" is not the end of a sentence. */
const TITLE_END = /\b(?:Mr|Mrs|Ms|Dr|Prof|St)\.$/
const QUESTION = /\?[!?]*["'”’»)\]]*$/

function sentences(line: string): string[] {
  const found: string[] = []
  for (const part of line.replace(/\s+/g, ' ').replace(SENTENCE_END, '$1\n').split('\n')) {
    const before = found.at(-1)
    if (before && TITLE_END.test(before)) found[found.length - 1] = `${before} ${part}`
    else found.push(part)
  }
  // Leaves out what holds no words, such as the number of a list item.
  return found.filter((s) => /\p{L}/u.test(s))
}

/** One line of plain words, cut at a word when it is long. */
const short = (text: string) => plainText(text.replace(/\s+/g, ' '), MAX_LENGTH)

/** The last question in a reply, or its last sentence when it asks nothing. */
export function lastQuestion(reply: string): string {
  // With its own length as the limit, plainText cuts nothing off.
  const all = plainText(reply, reply.length).split('\n').flatMap(sentences)
  return short(all.findLast((s) => QUESTION.test(s)) ?? all.at(-1) ?? '')
}

/**
 * The words a conversation stopped at: what the companion last asked, or the
 * start of what the writer said when no reply came. A reply that is still
 * arriving does not count yet, and neither does the opening message that nopy
 * writes about an entry: the writer did not say it.
 */
export function lastWords(session: ChatSession): { from: 'writer' | 'companion'; text: string } | null {
  const last = session.messages.findLast((m) => !m.streaming && m.content.trim() !== '')
  if (!last || (last === session.messages[0] && isOpeningByNopy(session))) return null
  return last.role === 'assistant'
    ? { from: 'companion', text: lastQuestion(last.content) }
    : { from: 'writer', text: short(plainText(last.content, last.content.length)) }
}
