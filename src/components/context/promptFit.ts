import { buildSystemPrompt, conversationReserve, renderInjectedItem } from '../../services/contextAssembler'
import { toInjectedItems } from '../../services/contextResolver'
import { estimateTokens } from '../../utils/tokenEstimator'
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

/**
 * What the next prompt will hold. `buildSystemPrompt` answers, the code that
 * builds the real one and that the companion's page asks too, so neither page
 * can say that something is read when it is not.
 */
export function fitPrompt({ resolved, profile, entries, systemPrompt, window, maxOutputTokens, journalIndexLimit }: PromptInputs): PromptFit {
  const items = toInjectedItems(resolved)
  const build = (injectedItems: typeof items) =>
    buildSystemPrompt(profile, entries, systemPrompt, null, { injectedItems, window, maxOutputTokens, journalIndexLimit })

  const base = estimateTokens(build([]).system)
  const wanted = items.reduce((sum, item) => sum + estimateTokens(renderInjectedItem(item, profile, entries, journalIndexLimit)), base)
  const leftOut = new Set(build(items).parts.filter((part) => !part.fits).map((part) => part.id))
  return { leftOut, base, wanted, limit: Math.max(window - maxOutputTokens - conversationReserve(window), 0) }
}
