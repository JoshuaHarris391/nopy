import { useCallback, useEffect, useRef, useState } from 'react'
import { useSettingsStore } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { useProfileStore } from '../../stores/profileStore'
import { useJournalStore } from '../../stores/journalStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { streamChatResponse, sendMessage, LlmError, LLM_ERROR_MESSAGES, type LlmConfig } from '../../services/llm'
import { TOKEN_LIMITS, getModelContextWindow, resolveHostedModelId } from '../../services/models'
import { assembleContext } from '../../services/contextAssembler'
import { resolveContextItems, toInjectedItems } from '../../services/contextResolver'
import { useLocalModels } from '../../hooks/useLocalModels'
import { getTherapyPrompt, type TherapyType } from '../../services/prompts/therapists'
import type { ChatUsage } from '../../types/chat'

/**
 * Translate dispatcher errors into the curated user-facing copy from
 * LLM_ERROR_MESSAGES. For non-LlmError throws (rare — usually a code
 * bug), fall back to the raw message.
 */
function renderErrorMessage(error: unknown): string {
  if (error instanceof LlmError) return error.message || LLM_ERROR_MESSAGES[error.code]
  return `I'm sorry, I encountered an error: ${error instanceof Error ? error.message : String(error)}`
}

/**
 * The chat send pipeline, extracted from ChatView: session bootstrap,
 * context assembly (profile + journal index + Context Workspace), streaming
 * with inline + toast error surfacing, and post-exchange title generation.
 * ChatView keeps only layout and navigation concerns.
 */
export function useChatSend({
  llmConfig,
  ready,
  maxOutputTokens,
  contextBudget,
  therapyType,
  snapToBottom,
}: {
  llmConfig: LlmConfig
  ready: boolean
  maxOutputTokens: number
  contextBudget: number
  therapyType: TherapyType
  /** Called after the user/placeholder messages are appended so the view can scroll. */
  snapToBottom: () => void
}) {
  const localBaseUrl = useSettingsStore((s) => s.localBaseUrl)
  // Probe LM Studio only in local mode so we can size the budget to the loaded
  // window; in hosted modes we pass no models and fall back to the static map.
  const { models: localModels } = useLocalModels(llmConfig.provider === 'local' ? localBaseUrl : '')
  const localModelsRef = useRef(localModels)
  useEffect(() => { localModelsRef.current = localModels }, [localModels])

  const [generatingTitleId, setGeneratingTitleId] = useState<string | null>(null)

  /** Give a conversation a title after its first exchange. */
  const nameConversation = useCallback(async (sessionId: string) => {
    const { getSession, startRequest, updateSessionTitle } = useChatStore.getState()
    const { signal, done } = startRequest(sessionId)
    try {
      const session = await getSession(sessionId)
      if (signal.aborted || !session || session.title !== 'New conversation' || session.messages.length < 2) return
      setGeneratingTitleId(sessionId)
      const snippet = session.messages.slice(0, 4).map((m) => `${m.role}: ${m.content.slice(0, 200)}`).join('\n')
      const title = await sendMessage(
        llmConfig,
        'lightweight',
        'You generate short titles for conversations. Respond with ONLY the title, nothing else.',
        [{ role: 'user', content: `Generate a short title for this conversation. Format: "YYYY-MM-DD — topic" where the date is ${new Date().toISOString().slice(0, 10)} and topic is 2-4 words.\n\nConversation:\n${snippet}` }],
        TOKEN_LIMITS.titleGeneration,
        signal,
      )
      if (title.trim() && !signal.aborted) await updateSessionTitle(sessionId, title.trim())
    } catch (e) {
      if (!signal.aborted) console.error('Title generation failed:', e)
    } finally {
      done()
      setGeneratingTitleId((current) => (current === sessionId ? null : current))
    }
  }, [llmConfig])

  const handleSend = useCallback(async (content: string) => {
    if (!ready) return

    // Read activeSessionId from the store at call time, not from the
    // useCallback closure. ChatView opens a conversation about an entry and
    // sends its first message straight after, and the closure would still
    // hold the conversation, if any, from the render before that.
    const sessionId = useChatStore.getState().activeSessionId ?? await useChatStore.getState().createSession()

    // From here on the reply goes by its conversation, never by what is open:
    // the writer can open another one, or leave the page, at any await below.
    const reply = useChatStore.getState().startReply(sessionId, {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    })
    if (!reply) return
    const { signal } = reply

    // Snap to bottom once both messages are in the DOM
    snapToBottom()

    try {
      // The prompt carries the entry as it reads now, not as it read when the
      // conversation began. Nothing changes when the entry has not been edited,
      // so the cached prompt prefix stays valid.
      await useChatStore.getState().refreshEntryContext(sessionId)
      if (signal.aborted) return

      // Belt-and-suspenders for the mount-time loadProfile() effect: if the
      // user sends before that effect resolves (or it never ran because this
      // is the first time anyone reads the profile) hydrate it now so the
      // first message never goes out without personalisation.
      if (!useProfileStore.getState().loaded) {
        await useProfileStore.getState().loadProfile()
        if (signal.aborted) return
      }

      // Resolve the Context Workspace selection (notes + profile/index, in the
      // user's chosen order). If the store hasn't hydrated yet, do it now so we
      // never fall back to the un-curated default mid-session.
      if (!useContextStore.getState().loaded) {
        await useContextStore.getState().loadContext()
        if (signal.aborted) return
      }

      const session = await useChatStore.getState().getSession(sessionId)
      if (signal.aborted) return
      if (!session) throw new Error('This conversation could not be opened.')

      const profile = useProfileStore.getState().profile
      const entries = useJournalStore.getState().entries
      const ctx = useContextStore.getState()
      const journalIndexLimit = useSettingsStore.getState().journalIndexLimit
      const resolved = resolveContextItems(ctx.notes, ctx.injection, profile, entries, journalIndexLimit)
      const injectedItems = toInjectedItems(resolved)
      const hostedId = resolveHostedModelId(llmConfig)
      const catalogWindow = llmConfig.provider === 'local' ? undefined : useModelCatalogStore.getState().contextWindowFor(hostedId)
      const { tokens: window } = getModelContextWindow(
        llmConfig,
        localModelsRef.current,
        useSettingsStore.getState().modelContextWindowOverride,
        catalogWindow,
      )

      const { system, messages } = assembleContext(
        session,
        profile,
        entries,
        getTherapyPrompt(therapyType),
        contextBudget,
        session.entryContext ?? undefined,
        { injectedItems, window, maxOutputTokens, journalIndexLimit },
      )

      const usage = await new Promise<ChatUsage | undefined>((resolve, reject) => {
        // A stopped reply reports nothing more, so stop waiting for it here.
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        streamChatResponse(
          llmConfig,
          'main',
          system,
          messages.filter((m) => !!m.content),
          maxOutputTokens,
          (fullText) => useChatStore.getState().updateStreamingMessage(reply, fullText),
          (_fullText, billed) => resolve(billed),
          reject,
          // Stable per-conversation routing hint so Venice keeps hitting the
          // backend holding this session's cached prefix (no-op elsewhere).
          sessionId,
          signal,
        ).catch(reject)
      })
      await useChatStore.getState().finalizeStreamingMessage(reply, usage)
    } catch (error) {
      // Stopping a reply rejects too, and is not a failure.
      if (signal.aborted) return
      console.error('Chat error:', error)
      const message = renderErrorMessage(error)
      // Inline error in the assistant placeholder so the conversation
      // history shows what happened in context.
      useChatStore.getState().updateStreamingMessage(reply, message)
      await useChatStore.getState().finalizeStreamingMessage(reply)
      // Plus a notice under the header so users can't miss an error
      // that happens off-screen (e.g. they scrolled up). Title is
      // intentionally generic — the actionable copy lives in `message`.
      useNotificationStore.getState().push({
        kind: 'error',
        title: 'Chat error',
        message,
      })
      return
    }

    await nameConversation(sessionId)
  }, [llmConfig, ready, maxOutputTokens, contextBudget, therapyType, snapToBottom, nameConversation])

  return { handleSend, generatingTitleId }
}
