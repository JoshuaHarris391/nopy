export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  streaming?: boolean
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
 * the provider's returned `usage` (currently Anthropic only) — NOT from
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
  /** A copy of the entry. The journal's own text is used while the entry is there. */
  entryContext?: ChatEntryContext | null
  /** The entry's file name when last seen. How conversations were linked before `entryId`. */
  entryContextRef?: string | null
  /**
   * Set when the entry is deleted. The copy above is then the only one left, so
   * it is written to chat.ndjson, which otherwise leaves it out.
   */
  entryDeleted?: boolean
  /**
   * Cumulative billed token usage for the conversation. Absent on sessions
   * created before this feature, and on sessions run against providers that
   * don't report usage (OpenAI/local) — callers treat absence as "unknown".
   */
  usage?: ChatUsage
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
  lastMessagePreview: string
}
