import { useCallback, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { ROOT_STATE, selectCanGoBack, useNavigationStore } from '../../stores/navigationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { isLlmConfigured } from '../../services/llm'
import { conversationPath } from '../../services/conversationLinks'
import { conversationTitle } from '../../utils/conversationTitle'
import { useLocalModels } from '../../hooks/useLocalModels'
import { pageColumn } from '../ui/pageWidth'
import { MainHeader } from '../ui/MainHeader'
import { formatUsage, usageBreakdown } from '../../utils/formatUsage'
import { ChatInput } from './ChatInput'
import { ChatMessageList } from './ChatMessageList'
import { CompanionPage } from './CompanionPage'
import { SetupLine } from './CompanionSetup'
import { ReadingLine } from './ReadingLine'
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
  const showTokenUsage = useSettingsStore((s) => s.showTokenUsage)
  // Everything below goes by this one, never by what the store has open.
  const shown = useOpenConversation(conversationId)
  const listedTitle = useChatStore((s) => s.sessions.find((meta) => meta.id === conversationId)?.title)
  const draft = useChatStore((s) => (shown && s.drafts[shown.id]) || '')
  const setDraft = useChatStore((s) => s.setDraft)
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

  const { scrollContainerRef, messagesEndRef, handleScroll, snapToBottom } = useChatScroll(shown)

  const { handleSend, retry } = useChatSend({
    llmConfig,
    ready,
    localModels,
    snapToBottom,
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

  // Opening a conversation puts the cursor in the message box. Without a
  // provider there is none, so focus goes to the conversation itself.
  const conversationRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (shownId && !ready && document.activeElement === document.body) conversationRef.current?.focus()
  }, [shownId, ready])

  const cameFromRef = useRef<string | null>(null)
  useEffect(() => {
    if (conversationId) cameFromRef.current = conversationId
  }, [conversationId])

  const inputRef = useRef<HTMLTextAreaElement>(null)

  // The button can be pressed again before the conversation is there.
  const starting = useRef(false)
  const handleNew = useCallback(async () => {
    if (starting.current) return
    starting.current = true
    try {
      const id = await startConversation()
      if (onCompanionPageRef.current) navigate(conversationPath(id))
    } finally {
      starting.current = false
    }
  }, [startConversation, navigate])

  const canGoBack = useNavigationStore(selectCanGoBack)
  // Opened with nothing before it, a conversation still has the way to the
  // companion's page, which takes its place and so does not lead back to it.
  const back = canGoBack ? undefined
    : { label: 'Companion', onBack: () => navigate('/chat', { replace: true, state: ROOT_STATE }) }

  if (!conversationId) {
    if (arriving) return <MainHeader width="reading" title="Companion" />
    return (
      <CompanionPage
        ready={ready}
        onOpen={(id) => navigate(conversationPath(id))}
        onNew={handleNew}
        onBackToEntry={entryWaits ? backToEntry : undefined}
        cameFromRef={cameFromRef}
      />
    )
  }

  const isStreaming = shown?.messages.some((m) => m.streaming) ?? false

  return (
    <div ref={conversationRef} tabIndex={-1} className="flex-1 flex flex-col overflow-hidden min-w-0" style={{ outline: 'none' }}>
      <MainHeader width="reading" title={conversationTitle(shown?.title ?? listedTitle ?? '')} back={back}>
        {shown && shown.messages.length > 0 && (
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
            {shown.messages.length} {shown.messages.length === 1 ? 'message' : 'messages'}
          </span>
        )}
        {showTokenUsage && shown?.usage && (
          <span
            title={`Estimated tokens billed for this conversation, cache-adjusted (reads ~0.1×, writes ~1.25×). Raw: ${usageBreakdown(shown.usage)}`}
            style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}
          >
            {formatUsage(shown.usage)}
          </span>
        )}
      </MainHeader>

      <ChatMessageList
        session={shown}
        ready={ready}
        onRetry={() => { if (shown) void retry(shown.id) }}
        scrollContainerRef={scrollContainerRef}
        onScroll={handleScroll}
        messagesEndRef={messagesEndRef}
      />

      {/* Input pinned below scroll area */}
      {shown && (
        <div className="chat-frame" style={{ paddingBottom: ready ? 22 : undefined }}>
          <div style={pageColumn('reading')}>
            {ready ? (
              <ChatInput
                inputRef={inputRef}
                conversationId={shown.id}
                value={draft}
                onChange={(text) => setDraft(shown.id, text)}
                onSend={(text) => { setDraft(shown.id, ''); void handleSend(shown.id, text) }}
                disabled={isStreaming}
              />
            ) : <SetupLine />}
            {ready && <ReadingLine session={shown} draft={draft} llmConfig={llmConfig} localModels={localModels} />}
          </div>
        </div>
      )}
    </div>
  )
}
