import { useCallback, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { NEW_CONVERSATION, useChatStore } from '../../stores/chatStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { isLlmConfigured } from '../../services/llm'
import { conversationPath } from '../../services/conversationLinks'
import { useLocalModels } from '../../hooks/useLocalModels'
import { MainHeader } from '../ui/MainHeader'
import { CompanionPage } from './CompanionPage'
import { ConversationPage } from './ConversationPage'
import { useArrival } from './useArrival'
import { useChatScroll } from './useChatScroll'
import { useChatSend } from './useChatSend'
import { useOpenConversation } from './useOpenConversation'

/**
 * `/chat` is the companion's page and `/chat/:id` is one conversation. Both are
 * this component, so sending and arriving carry on while the address changes.
 */
export function ChatView() {
  const { conversationId } = useParams<{ conversationId?: string }>()
  const navigate = useNavigate()
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const ready = isLlmConfigured(llmConfig)
  // Ask LM Studio how much its model can take only when it is the one in use.
  const { models: localModels } = useLocalModels(llmConfig.provider === 'local' ? llmConfig.localBaseUrl : '')
  // Everything below goes by this one, never by what the store has open.
  const shown = useOpenConversation(conversationId)
  const setVisibleSession = useChatStore((s) => s.setVisibleSession)
  const startConversation = useChatStore((s) => s.startConversation)
  const profileLoaded = useProfileStore((s) => s.loaded)
  const loadProfile = useProfileStore((s) => s.loadProfile)
  const contextLoaded = useContextStore((s) => s.loaded)
  const loadContext = useContextStore((s) => s.loadContext)

  // Load the psychological profile from IDB on mount so the first send has
  // it available. Without this, a user opening the app and going straight
  // to /chat sends with profile=null because nothing else hydrates it
  // (loadProfile is otherwise only called from ProfileView).
  useEffect(() => {
    if (!profileLoaded) loadProfile()
  }, [profileLoaded, loadProfile])

  // Load the Context Workspace selection so the first send injects the right
  // material. Without it, the send-time hydration below still covers it.
  useEffect(() => {
    if (!contextLoaded) loadContext()
  }, [contextLoaded, loadContext])

  // Warm the LiteLLM context-window catalog so the first send sizes the budget
  // to the model's real window.
  useEffect(() => { useModelCatalogStore.getState().ensure() }, [])

  const scroll = useChatScroll(shown)

  const { handleSend, retry } = useChatSend({
    llmConfig,
    ready,
    localModels,
  })

  // Opening a conversation takes a moment, in which the writer can go somewhere
  // else. They are not brought back from there.
  const onCompanionPageRef = useRef(false)
  useEffect(() => {
    onCompanionPageRef.current = !conversationId
    return () => { onCompanionPageRef.current = false }
  }, [conversationId])

  const { arriving, entryWaits, backToEntry } = useArrival({ conversationId, onCompanionPageRef, ready, onSend: handleSend })

  // A failed reply is only announced when its conversation is not here to say so.
  const shownId = shown?.id ?? null
  useEffect(() => {
    setVisibleSession(shownId)
    return () => setVisibleSession(null)
  }, [shownId, setVisibleSession])

  const cameFromRef = useRef<string | null>(null)
  useEffect(() => {
    if (conversationId) cameFromRef.current = conversationId
  }, [conversationId])

  // Enter can be pressed again before the conversation is there.
  const starting = useRef(false)
  const handleStart = useCallback(async (text: string) => {
    if (starting.current) return
    starting.current = true
    try {
      const id = await startConversation()
      // Nothing is sent in private mode, so the words have to stay where they are.
      if (useSettingsStore.getState().privateMode) return
      const { drafts, setDraft } = useChatStore.getState()
      if (drafts[NEW_CONVERSATION]?.trim() === text) setDraft(NEW_CONVERSATION, '')
      // Someone who has gone elsewhere meanwhile still asked for this, and is not brought back.
      if (onCompanionPageRef.current) {
        // From here on, so that a reply that fails at once is not announced beside its own conversation.
        setVisibleSession(id)
        navigate(conversationPath(id))
      }
      void handleSend(id, text)
    } catch (e) {
      console.error('[ChatView] Could not start a conversation:', e)
      useNotificationStore.getState().push({
        kind: 'error', title: 'The conversation could not be started', message: 'Your words are still in the box, and nothing was sent.',
      })
    } finally {
      starting.current = false
    }
  }, [startConversation, handleSend, setVisibleSession, navigate])

  if (!conversationId) {
    if (arriving) return <MainHeader width="reading" title="Conversations" />
    return (
      <CompanionPage
        ready={ready}
        onOpen={(id) => navigate(conversationPath(id))}
        onStart={(text) => void handleStart(text)}
        llmConfig={llmConfig}
        localModels={localModels}
        onBackToEntry={entryWaits ? backToEntry : undefined}
        cameFromRef={cameFromRef}
      />
    )
  }

  return (
    <ConversationPage
      key={conversationId}
      session={shown}
      ready={ready}
      llmConfig={llmConfig}
      localModels={localModels}
      scroll={scroll}
      onSend={(text) => { if (shown) void handleSend(shown.id, text) }}
      onRetry={() => { if (shown) void retry(shown.id) }}
    />
  )
}
