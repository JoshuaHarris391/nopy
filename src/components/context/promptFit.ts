import { assembleContext, conversationReserve, renderInjectedItem } from '../../services/contextAssembler'
import { toInjectedItems } from '../../services/contextResolver'
import { estimateTokens } from '../../utils/tokenEstimator'
import type { ChatSession } from '../../types/chat'
import type { ResolvedContextItem } from '../../types/context'
import type { JournalEntry } from '../../types/journal'
import type { PsychologicalProfile } from '../../types/profile'

interface PromptInputs {
  resolved: ResolvedContextItem[]
  profile: PsychologicalProfile | null
  entries: JournalEntry[]
  systemPrompt: string
  /** What the model can take, in tokens. */
  window: number
  maxOutputTokens: number
  journalIndexLimit: number
}

export interface PromptFit {
  /** Items the companion was asked to read that the prompt leaves out, by id. */
  leftOut: Set<string>
  /** Tokens in the companion's own instructions. */
  base: number
  /** Tokens in the instructions and everything it was asked to read, left out or not. */
  wanted: number
  /** Tokens there is room for, after the reply and the conversation have theirs. */
  limit: number
}

const NO_CONVERSATION: ChatSession = {
  id: 'what-nopy-reads', title: '', messages: [], summary: null, createdAt: '', updatedAt: '', status: 'active',
}

/**
 * What the next prompt will hold. It is built by `assembleContext`, the code
 * that builds the real one, and compared with what was asked for, so the page
 * cannot say that something is read when it is not.
 *
 * Blocks are added in order and one that does not fit is skipped. So walking
 * the text finds each one: a block that is not next in line was left out.
 */
export function fitPrompt({ resolved, profile, entries, systemPrompt, window, maxOutputTokens, journalIndexLimit }: PromptInputs): PromptFit {
  const items = toInjectedItems(resolved)
  const build = (injectedItems: typeof items) =>
    assembleContext(NO_CONVERSATION, profile, entries, systemPrompt, Infinity, undefined, { injectedItems, window, maxOutputTokens, journalIndexLimit }).system

  const instructions = build([])
  const prompt = build(items)
  const leftOut = new Set<string>()
  const base = estimateTokens(instructions)
  let wanted = base
  let at = instructions.length
  for (const item of items) {
    const block = renderInjectedItem(item, profile, entries, journalIndexLimit)
    wanted += estimateTokens(block)
    if (prompt.startsWith(block, at)) at += block.length
    else leftOut.add(item.id)
  }
  return { leftOut, base, wanted, limit: Math.max(window - maxOutputTokens - conversationReserve(window), 0) }
}
