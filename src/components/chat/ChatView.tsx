import { useEffect, useCallback, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { useProfileStore } from '../../stores/profileStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { isLlmConfigured } from '../../services/llm'
import { conversationTitle } from '../../utils/conversationTitle'
import { useLocalModels } from '../../hooks/useLocalModels'
import { pageColumn } from '../ui/pageWidth'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { MainHeader } from '../ui/MainHeader'
import { formatUsage, usageBreakdown } from '../../utils/formatUsage'
import { ChatInput } from './ChatInput'
import { ChatSessionPanel } from './ChatSessionPanel'
import { ChatMessageList } from './ChatMessageList'
import { CompanionSetup, ReadsLink, SetupLine } from './CompanionSetup'
import { ReadingStrip } from './ReadingStrip'
import { useArrival } from './useArrival'
import { useChatScroll } from './useChatScroll'
import { useChatSend } from './useChatSend'

export function ChatView() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const ready = isLlmConfigured(llmConfig)
  // Ask LM Studio how much its model can take only when it is the one in use.
  const { models: localModels } = useLocalModels(llmConfig.provider === 'local' ? llmConfig.localBaseUrl : '')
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

  const { scrollContainerRef, messagesEndRef, handleScroll, snapToBottom } = useChatScroll(activeSession)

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

  const inputRef = useRef<HTMLTextAreaElement>(null)

  const handleNewSession = useCallback(async () => {
    await startConversation()
  }, [startConversation])

  const handleSelectSession = async (id: string) => {
    readInstead()
    await loadSession(id)
    // The one that was open already does not open again, so say it here.
    inputRef.current?.focus()
  }

  const isStreaming = shown?.messages.some((m) => m.streaming) ?? false

  return (
    <div className="flex flex-1 overflow-hidden relative">
      <ChatSessionPanel
        sessions={sessions}
        activeSessionId={waitingEntry ? null : activeSessionId}
        onSelect={handleSelectSession}
        onCreate={ready ? handleNewSession : undefined}
        onRename={(id, title) => updateSessionTitle(id, title)}
        onDelete={(id) => deleteSession(id)}
        generatingTitleId={generatingTitleId}
      />

      {/* Chat area with its own header */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <MainHeader width="reading" title={shown ? conversationTitle(shown.title) : 'Companion'}>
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

        {shown && ready && <ReadingStrip session={shown} draft={draft} llmConfig={llmConfig} localModels={localModels} />}

        <ChatMessageList
          session={shown}
          ready={ready}
          placeholder={!loaded ? null : !ready
            ? <CompanionSetup onBackToEntry={waitingEntry ? backToEntry : undefined} />
            : (
              <EmptyState
                title="Start a conversation"
                description="The companion replies to what you write."
                action={<>
                  <Button onClick={handleNewSession}>New conversation</Button>
                  <p style={{ marginTop: 20 }}><ReadsLink /></p>
                </>}
              />
            )}
          onRetry={retry}
          scrollContainerRef={scrollContainerRef}
          onScroll={handleScroll}
          messagesEndRef={messagesEndRef}
        />

        {/* Input pinned below scroll area */}
        {shown && (
          <div className="chat-frame">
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
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
