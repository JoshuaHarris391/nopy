export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  /** Only while the reply is arriving. */
  streaming?: boolean
  /**
   * Set on a reply that ended early: the request failed, or it was stopped, by
   * private mode or by nopy closing. `content` is whatever had arrived.
   * Replies that failed in v0.11 and before have no mark, and hold the error
   * message as their content.
   */
  unfinished?: 'failed' | 'stopped'
  /** What went wrong, for the writer. Kept out of `content`, which is sent to the provider as the companion's words. */
  error?: string
}

export interface ChatEntryContext {
  /** The entry's id. Absent on copies made before conversations were linked by id. */
  id?: string
  title: string
  content: string
  date?: string
}

/**
 * Billed token usage accumulated across every turn of a session. Sourced from
 * the provider's returned `usage` (Anthropic and Venice) — NOT from
 * client-side estimation — so it reflects what the user is actually charged.
 * `input`/`output` are the standard-rate tokens; `cacheRead` (~0.1x) and
 * `cacheWrite` (~1.25x) are the prompt-caching tokens, tracked separately so a
 * cost estimate stays accurate and the caching reduction is visible.
 */
export interface ChatUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface ChatSession {
  id: string
  title: string
  /** The writer typed the title, so it is never replaced, whatever is in it. */
  namedByWriter?: boolean
  messages: ChatMessage[]
  summary: string | null
  createdAt: string
  updatedAt: string
  status: 'active' | 'archived'
  /**
   * The journal entry this conversation is about. `null` means there is none,
   * or that it was looked for and not found. Absent on conversations saved
   * before the field existed, until chatStore has matched them to the journal.
   */
  entryId?: string | null
  /** A copy of the entry, brought up to date before each use. Removed when the entry is deleted. */
  entryContext?: ChatEntryContext | null
  /** The entry's file name when last seen. How conversations were linked before `entryId`. */
  entryContextRef?: string | null
  /**
   * Cumulative billed token usage for the conversation. Absent on sessions
   * created before this feature, and on sessions run against providers that
   * don't report usage (OpenAI/local) — callers treat absence as "unknown".
   */
  usage?: ChatUsage
}

/** What the writer last said in a conversation, as one line of plain words, and when. */
export interface LastSaid {
  text: string
  at: string
}

export interface ChatSessionMeta {
  id: string
  title: string
  summary: string | null
  createdAt: string
  updatedAt: string
  status: 'active' | 'archived'
  /** Same as on ChatSession, so an entry can find its conversation from the list alone. */
  entryId?: string | null
  messageCount: number
  /**
   * Null when the writer has said nothing. Absent in a list saved by v0.11.2 or
   * before, until chatStore has read the conversation.
   */
  lastSaid?: LastSaid | null
}
