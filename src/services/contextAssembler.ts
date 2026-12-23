import { estimateTokens } from '../utils/tokenEstimator'
import { entryTitle } from '../utils/entryTitle'
import type { ChatSession, ChatEntryContext } from '../types/chat'
import type { PsychologicalProfile } from '../types/profile'
import type { JournalEntry } from '../types/journal'
import type { ContextItemKind, InjectedContextItem } from '../types/context'

type Turn = { role: 'user' | 'assistant'; content: string }

/** Something the prompt was asked to carry, and whether there was room for it. */
export interface PromptPart {
  kind: ContextItemKind
  id: string
  title: string
  fits: boolean
}

interface SystemPrompt {
  system: string
  /** The chosen items that have something to say, in the prompt's order. */
  parts: PromptPart[]
}

interface FittedMessages {
  messages: Turn[]
  /** How many of the oldest messages there was no room for. */
  leftOut: number
}

interface AssembledContext {
  system: string
  messages: Turn[]
}

interface AssembleOptions {
  /**
   * Ordered list of context items to inject (from the Context Workspace).
   * - `undefined` → back-compat default: inject profile + index (today's
   *   behaviour, for callers/tests that predate the workspace).
   * - `[]` → inject nothing (the user emptied the shelf).
   * - `[...]` → inject exactly these, in order.
   */
  injectedItems?: InjectedContextItem[]
  /** Model context window in tokens; enables the window-aware message budget. */
  window?: number
  /** Output reserve (max_tokens) kept free for the model's reply. */
  maxOutputTokens?: number
  /** How many recent indexed entries to include in the journal index (0 = all). */
  journalIndexLimit?: number
}

/** Default cap on entries shown in the journal index table. `0` means "all". */
export const DEFAULT_JOURNAL_INDEX_LIMIT = 30

// --- Shared per-kind renderers -------------------------------------------------
// These are the single source of truth for how each context item becomes prompt
// text. Both the assembler (what gets sent) and the Context view's budget bar
// (via resolveContextItems → estimateTokens) call them, so the bar's per-item
// estimate always matches what the model actually receives.

/** Profile block: full profile (or summary fallback) + recurring themes. */
export function renderProfileBlock(profile: PsychologicalProfile | null): string {
  let s = ''
  if (profile?.fullProfile) {
    s += `\n\n## Psychological Profile\n${profile.fullProfile}`
  } else if (profile?.summary) {
    s += `\n\n## Current Psychological Profile\n${profile.summary}`
  }
  if (profile && profile.themes.length > 0) {
    const themesStr = profile.themes.map((t) => t.theme).join(', ')
    s += `\n\nRecurring themes: ${themesStr}`
  }
  return s
}

/** The entries the index block lists: those with insights, newest first, at most `limit` of them (0 = all). */
export function recentEntries(entries: JournalEntry[], limit: number): JournalEntry[] {
  const sorted = entries
    .filter((e) => e.indexed && e.summary)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return limit > 0 ? sorted.slice(0, limit) : sorted
}

/**
 * Journal index block: a markdown table of the most recent indexed entries.
 * `limit` caps how many are shown; `0` (or any value <= 0) means no cap — all
 * indexed entries are included.
 */
export function renderIndexBlock(entries: JournalEntry[], limit: number = DEFAULT_JOURNAL_INDEX_LIMIT): string {
  const sortedEntries = recentEntries(entries, limit)
  if (sortedEntries.length === 0) return ''
  const table = sortedEntries
    .map((e) => {
      const date = e.createdAt.slice(0, 10)
      const mood = e.mood ? `${e.mood.value}/10` : '-'
      const tags = e.tags.join(', ') || '-'
      return `| ${date} | ${entryTitle(e)} | ${mood} | ${tags} | ${e.summary} |`
    })
    .join('\n')
  return `\n\n## Journal Entry Index (${sortedEntries.length} most recent)\n| Date | Title | Mood | Tags | Summary |\n|------|-------|------|------|---------|${table ? '\n' + table : ''}`
}

/** A user note block. */
export function renderNoteBlock(title: string, content: string): string {
  return `\n\n## ${title}\n${content}`
}

/** Render one injected item to prompt text using the source data it needs. */
export function renderInjectedItem(
  item: InjectedContextItem,
  profile: PsychologicalProfile | null,
  entries: JournalEntry[],
  journalIndexLimit: number = DEFAULT_JOURNAL_INDEX_LIMIT,
): string {
  switch (item.kind) {
    case 'profile':
      return renderProfileBlock(profile)
    case 'index':
      return renderIndexBlock(entries, journalIndexLimit)
    case 'note':
      return renderNoteBlock(item.title, item.content)
    default:
      return ''
  }
}

/** Headroom kept for the live conversation, proportional to the window. */
export function conversationReserve(window: number): number {
  return Math.min(Math.max(Math.round(0.2 * window), 2_000), 50_000)
}

/**
 * The system prompt, and which of the chosen items are in it. The companion's
 * page asks this too, to say what the next message will carry, so what it says
 * cannot differ from what is sent.
 *
 * Providers reuse a prompt they have seen and charge less for it, so the text
 * and its order must not change without a reason.
 */
export function buildSystemPrompt(
  profile: PsychologicalProfile | null,
  entries: JournalEntry[],
  systemPrompt: string,
  entryContext: ChatEntryContext | null | undefined,
  { injectedItems, window, maxOutputTokens = 0, journalIndexLimit = DEFAULT_JOURNAL_INDEX_LIMIT }: AssembleOptions,
): SystemPrompt {
  const today = new Date().toLocaleDateString('en-AU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  let system = systemPrompt + `\n\nToday's date: ${today}`
  const parts: PromptPart[] = []

  if (injectedItems === undefined) {
    // Back-compat: no workspace selection supplied — inject profile + index.
    system += renderProfileBlock(profile)
    system += renderIndexBlock(entries, journalIndexLimit)
  } else {
    // Injection-driven: render the chosen items in order, stopping if the
    // running total would crowd out the live conversation (only when we know
    // the window). Skips are reported in `parts` — never silently truncated.
    const ceiling = window ? window - maxOutputTokens - conversationReserve(window) : Infinity
    let injectedTokens = estimateTokens(system)
    for (const item of injectedItems) {
      const block = renderInjectedItem(item, profile, entries, journalIndexLimit)
      if (!block) continue
      const blockTokens = estimateTokens(block)
      const fits = !window || injectedTokens + blockTokens <= ceiling
      parts.push({ kind: item.kind, id: item.id, title: item.title, fits })
      if (!fits) continue
      system += block
      injectedTokens += blockTokens
    }
  }

  // Focused entry context last — highest attention position.
  if (entryContext) {
    const dateStr = entryContext.date ? new Date(entryContext.date).toLocaleDateString() : 'undated'
    system += `\n\n## Current Session Focus\nThis journal entry is the focus of the entire session. Reference its specific content throughout the conversation when relevant. Do not ask the user to share it — you have the full text below.\n\n**${entryContext.title}** (${dateStr})\n\n${entryContext.content}`
  }

  return { system, parts }
}

/** The part of a conversation that fits beside a system prompt of `systemTokens`: the newest messages. */
export function fitMessages(
  session: Pick<ChatSession, 'messages' | 'summary'>,
  systemTokens: number,
  contextBudget: number,
  { window, maxOutputTokens = 0 }: AssembleOptions,
): FittedMessages {
  const messages: Turn[] = []

  // If session has a summary and many messages, inject it as context
  if (session.summary && session.messages.length > 20) {
    messages.push({
      role: 'user',
      content: `[Continuing a previous conversation. Summary of earlier discussion: ${session.summary}]`,
    })
    messages.push({
      role: 'assistant',
      content: "I remember our conversation. Let's continue from where we left off.",
    })
  }

  // Window-aware message budget: when we know the window, the whole prompt
  // (system + messages) must fit inside `window − maxOutputTokens`. Otherwise
  // fall back to the flat contextBudget (legacy behaviour).
  const effectiveBudget = window ? Math.min(contextBudget, window - maxOutputTokens) : contextBudget
  const remainingBudget = effectiveBudget - systemTokens - estimateTokens(JSON.stringify(messages))

  const recentMessages: Turn[] = []
  let tokenCount = 0
  let leftOut = 0

  // Walk backwards through messages to get most recent that fit
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const msg = session.messages[i]
    if (msg.streaming) continue
    const msgTokens = estimateTokens(msg.content) + 10 // overhead
    if (tokenCount + msgTokens > remainingBudget && recentMessages.length > 0) {
      leftOut = session.messages.slice(0, i + 1).filter((m) => !m.streaming && m.content).length
      break
    }
    recentMessages.unshift({ role: msg.role, content: msg.content })
    tokenCount += msgTokens
  }

  return { messages: [...messages, ...recentMessages], leftOut }
}

export function assembleContext(
  session: ChatSession,
  profile: PsychologicalProfile | null,
  entries: JournalEntry[],
  systemPrompt: string,
  contextBudget: number = 30000,
  entryContext?: ChatEntryContext,
  options: AssembleOptions = {},
): AssembledContext {
  const { system, parts } = buildSystemPrompt(profile, entries, systemPrompt, entryContext, options)
  const systemTokens = estimateTokens(system)
  const { messages, leftOut } = fitMessages(session, systemTokens, contextBudget, options)

  console.log(
    '[contextAssembler] Session:', session.id, '| system:', systemTokens, 'tokens | window:', options.window ?? 'n/a',
    '| items:', parts.map((p) => `${p.fits ? '✓' : '✗'} ${p.id}`).join(', ') || 'default or none',
    '| entry:', entryContext ? 'yes' : 'no', '| messages:', messages.length, 'of', session.messages.length,
    leftOut > 0 ? `(${leftOut} oldest left out)` : '',
  )
  return { system, messages }
}
