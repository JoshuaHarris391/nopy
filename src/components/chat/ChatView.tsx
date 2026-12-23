import { useEffect, useCallback } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { useProfileStore } from '../../stores/profileStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { isLlmConfigured } from '../../services/llm'
import { conversationTitle } from '../../utils/conversationTitle'
import { useLocalModels } from '../../hooks/useLocalModels'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { MainHeader } from '../ui/MainHeader'
import { formatUsage, usageBreakdown } from '../../utils/formatUsage'
import { ChatInput } from './ChatInput'
import { ChatSessionPanel } from './ChatSessionPanel'
import { ChatMessageList } from './ChatMessageList'
import { CompanionSetup, SetupLine } from './CompanionSetup'
import { ReadingStrip } from './ReadingStrip'
import { useArrival } from './useArrival'
import { useChatScroll } from './useChatScroll'
import { useChatSend } from './useChatSend'

export function ChatView() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const ready = isLlmConfigured(llmConfig)
  // Ask LM Studio how much its model can take only when it is the one in use.
  const { models: localModels } = useLocalModels(llmConfig.provider === 'local' ? llmConfig.localBaseUrl : '')
  const sessionPanelCollapsed = useSettingsStore((s) => s.sessionPanelCollapsed)
  const toggleSessionPanel = useSettingsStore((s) => s.toggleSessionPanel)
  const setSessionPanelCollapsed = useSettingsStore((s) => s.setSessionPanelCollapsed)
  const showTokenUsage = useSettingsStore((s) => s.showTokenUsage)
  const sessions = useChatStore((s) => s.sessions)
  const activeSession = useChatStore((s) => s.activeSession)
  const activeSessionId = useChatStore((s) => s.activeSessionId)
  const loaded = useChatStore((s) => s.loaded)
  const draft = useChatStore((s) => (s.activeSessionId && s.drafts[s.activeSessionId]) || '')
  const setDraft = useChatStore((s) => s.setDraft)
  const setVisibleSession = useChatStore((s) => s.setVisibleSession)
  const startConversation = useChatStore((s) => s.startConversation)
  const loadSession = useChatStore((s) => s.loadSession)
  const updateSessionTitle = useChatStore((s) => s.updateSessionTitle)
  const deleteSession = useChatStore((s) => s.deleteSession)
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

  // Auto-collapse session panel below 1024px. One-way: never auto-expands.
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  useEffect(() => {
    if (isNarrow) setSessionPanelCollapsed(true)
  }, [isNarrow, setSessionPanelCollapsed])

  const { scrollContainerRef, messagesEndRef, handleScroll, snapToBottom } = useChatScroll(activeSession?.messages)

  const { handleSend, retry, generatingTitleId } = useChatSend({
    llmConfig,
    ready,
    localModels,
    snapToBottom,
  })

  const { waitingEntry, readInstead, backToEntry } = useArrival({ ready, onSend: handleSend })
  // The entry the writer came from takes the page until they pick a conversation.
  const shown = waitingEntry ? null : activeSession

  // A failed reply is only announced when its conversation is not here to say so.
  const shownId = shown?.id ?? null
  useEffect(() => {
    setVisibleSession(shownId)
    return () => setVisibleSession(null)
  }, [shownId, setVisibleSession])

  const handleNewSession = useCallback(async () => {
    await startConversation()
  }, [startConversation])

  const handleSelectSession = async (id: string) => {
    readInstead()
    await loadSession(id)
  }

  const isStreaming = shown?.messages.some((m) => m.streaming) ?? false

  return (
    <div className="flex flex-1 overflow-hidden relative">
      <ChatSessionPanel
        collapsed={sessionPanelCollapsed}
        onToggle={toggleSessionPanel}
        sessions={sessions}
        activeSessionId={waitingEntry ? null : activeSessionId}
        onSelect={handleSelectSession}
        onCreate={ready ? handleNewSession : undefined}
        onRename={(id, title) => updateSessionTitle(id, title)}
        onDelete={(id) => deleteSession(id)}
        generatingTitleId={generatingTitleId}
      />

      {/* Chat area with its own header */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <MainHeader title={shown ? conversationTitle(shown.title) : 'Companion'}>
          {shown && (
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

        {shown && ready && <ReadingStrip session={shown} draft={draft} llmConfig={llmConfig} localModels={localModels} />}

        <ChatMessageList
          session={shown}
          ready={ready}
          placeholder={!loaded ? null : !ready
            ? <CompanionSetup onBackToEntry={waitingEntry ? backToEntry : undefined} />
            : (
              <EmptyState
                title="Start a conversation"
                description="Say what’s on your mind, and the companion will reply."
                action={<Button onClick={handleNewSession}>New conversation</Button>}
              />
            )}
          onRetry={retry}
          scrollContainerRef={scrollContainerRef}
          onScroll={handleScroll}
          messagesEndRef={messagesEndRef}
        />

        {/* Input pinned below scroll area */}
        {shown && (
          <div style={{ padding: '0 44px' }}>
            <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto' }}>
              {ready ? (
                <ChatInput
                  conversationId={shown.id}
                  value={draft}
                  onChange={(text) => setDraft(shown.id, text)}
                  onSend={(text) => { setDraft(shown.id, ''); void handleSend(shown.id, text) }}
                  disabled={isStreaming}
                />
              ) : <SetupLine />}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
