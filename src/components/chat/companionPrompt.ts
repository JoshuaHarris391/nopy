import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { assembleContext, buildSystemPrompt, fitMessages } from '../../services/contextAssembler'
import { resolveContextItems, toInjectedItems } from '../../services/contextResolver'
import { getModelContextWindow, resolveHostedModelId } from '../../services/models'
import { getTherapyPrompt } from '../../services/prompts/therapists'
import { estimateTokens } from '../../utils/tokenEstimator'
import type { LlmConfig } from '../../services/llm'
import type { LocalModel } from '../../hooks/useLocalModels'
import type { ChatEntryContext, ChatSession } from '../../types/chat'

/**
 * What goes into a prompt besides the conversation itself. A request reads it
 * with `currentSources` as it is sent, and the page follows it with
 * `useSources`. Both then use the functions below, so what the page says the
 * companion reads is what it is sent.
 */
type Sources = ReturnType<typeof currentSources>

type State<S extends { getState: () => unknown }> = ReturnType<S['getState']>
const fromProfile = ({ profile }: State<typeof useProfileStore>) => ({ profile })
const fromJournal = ({ entries }: State<typeof useJournalStore>) => ({ entries })
const fromContext = ({ notes, injection }: State<typeof useContextStore>) => ({ notes, injection })
const fromSettings = ({ journalIndexLimit, therapyType, contextBudget, maxOutputTokens, modelContextWindowOverride }: State<typeof useSettingsStore>) =>
  ({ journalIndexLimit, therapyType, contextBudget, maxOutputTokens, modelContextWindowOverride })
const catalogWindow = (llmConfig: LlmConfig) => ({ contextWindowFor }: State<typeof useModelCatalogStore>) =>
  llmConfig.provider === 'local' ? undefined : contextWindowFor(resolveHostedModelId(llmConfig))

export function currentSources(llmConfig: LlmConfig, localModels: LocalModel[]) {
  return {
    ...fromProfile(useProfileStore.getState()),
    ...fromJournal(useJournalStore.getState()),
    ...fromContext(useContextStore.getState()),
    ...fromSettings(useSettingsStore.getState()),
    catalogWindow: catalogWindow(llmConfig)(useModelCatalogStore.getState()),
    llmConfig,
    localModels,
  }
}

export function useSources(llmConfig: LlmConfig, localModels: LocalModel[]): Sources {
  const profile = useProfileStore(useShallow(fromProfile))
  const journal = useJournalStore(useShallow(fromJournal))
  const context = useContextStore(useShallow(fromContext))
  const settings = useSettingsStore(useShallow(fromSettings))
  const window = useModelCatalogStore(catalogWindow(llmConfig))
  return useMemo(
    () => ({ ...profile, ...journal, ...context, ...settings, catalogWindow: window, llmConfig, localModels }),
    [profile, journal, context, settings, window, llmConfig, localModels],
  )
}

/** How much the model can take, and what the reply keeps of it. */
function room({ llmConfig, localModels, modelContextWindowOverride, catalogWindow, maxOutputTokens }: Sources) {
  return { window: getModelContextWindow(llmConfig, localModels, modelContextWindowOverride, catalogWindow).tokens, maxOutputTokens }
}

function promptOptions(sources: Sources) {
  const { notes, injection, profile, entries, journalIndexLimit } = sources
  return {
    injectedItems: toInjectedItems(resolveContextItems(notes, injection, profile, entries, journalIndexLimit)),
    journalIndexLimit,
    ...room(sources),
  }
}

/** The prompt for a conversation as it stands. */
export function promptFor(session: ChatSession, sources: Sources) {
  return assembleContext(
    session, sources.profile, sources.entries, getTherapyPrompt(sources.therapyType), sources.contextBudget,
    session.entryContext ?? undefined, promptOptions(sources),
  )
}

/** The system half of the next prompt: which chosen items are in it, and how much room it takes. */
export function readingFor(entryContext: ChatEntryContext | null, sources: Sources) {
  const { system, parts } = buildSystemPrompt(
    sources.profile, sources.entries, getTherapyPrompt(sources.therapyType), entryContext, promptOptions(sources),
  )
  return { parts, tokens: estimateTokens(system) }
}

/** How many of the oldest messages will not fit once `draft` is sent. */
export function messagesLeftOut(session: ChatSession, draft: string, systemTokens: number, sources: Sources): number {
  const next = { id: 'draft', role: 'user' as const, content: draft.trim(), timestamp: '' }
  return fitMessages({ ...session, messages: [...session.messages, next] }, systemTokens, sources.contextBudget, room(sources)).leftOut
}
