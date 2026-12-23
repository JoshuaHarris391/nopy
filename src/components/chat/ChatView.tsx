import { useEffect, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { useProfileStore } from '../../stores/profileStore'
import { useJournalStore } from '../../stores/journalStore'
import { usePendingEntryStore } from '../../stores/pendingEntryStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { isLlmConfigured } from '../../services/llm'
import { talkAboutMessage } from '../../services/conversationLinks'
import { useEnsureEntriesLoaded } from '../../hooks/useEnsureEntriesLoaded'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { MainHeader } from '../ui/MainHeader'
import { formatUsage, usageBreakdown } from '../../utils/formatUsage'
import { entryTitle } from '../../utils/entryTitle'
import { ChatInput } from './ChatInput'
import { ChatSessionPanel } from './ChatSessionPanel'
import { ChatMessageList } from './ChatMessageList'
import { useChatScroll } from './useChatScroll'
import { useChatSend } from './useChatSend'

/**
 * What a page passes to open the companion on an entry. The entry* fields are
 * what EntryEditor still sends; they go when the editor sends `talkAbout`.
 */
interface ChatRouteState {
  talkAbout?: string
  entryTitle?: string
  entryContent?: string
  entryDate?: string
}

/** The entry a route state asks about. Creation times rarely repeat; title and text settle it when they do. */
function entryIdFromState(state: ChatRouteState): string | null {
  if (state.talkAbout) return state.talkAbout
  let matches = useJournalStore.getState().entries.filter((e) => e.createdAt === state.entryDate)
  if (matches.length > 1) matches = matches.filter((e) => entryTitle(e) === state.entryTitle)
  if (matches.length > 1) matches = matches.filter((e) => e.content === state.entryContent)
  return matches[0]?.id ?? null
}

export function ChatView() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const ready = isLlmConfigured(llmConfig)
  const maxOutputTokens = useSettingsStore((s) => s.maxOutputTokens)
  const contextBudget = useSettingsStore((s) => s.contextBudget)
  const therapyType = useSettingsStore((s) => s.therapyType)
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
  const loadSessionList = useChatStore((s) => s.loadSessionList)
  const startConversation = useChatStore((s) => s.startConversation)
  const openConversationForEntry = useChatStore((s) => s.openConversationForEntry)
  const loadSession = useChatStore((s) => s.loadSession)
  const updateSessionTitle = useChatStore((s) => s.updateSessionTitle)
  const deleteSession = useChatStore((s) => s.deleteSession)
  const profileLoaded = useProfileStore((s) => s.loaded)
  const loadProfile = useProfileStore((s) => s.loadProfile)
  const contextLoaded = useContextStore((s) => s.loaded)
  const loadContext = useContextStore((s) => s.loadContext)

  const location = useLocation()
  const navigate = useNavigate()
  const handledArrival = useRef<ChatRouteState | null>(null)
  const entriesLoaded = useEnsureEntriesLoaded()
  const pendingEntryId = usePendingEntryStore((s) => s.pendingEntryId)

  useEffect(() => {
    if (!loaded) loadSessionList()
  }, [loaded, loadSessionList])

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
    maxOutputTokens,
    contextBudget,
    therapyType,
    snapToBottom,
  })

  const handleNewSession = useCallback(async () => {
    await startConversation()
  }, [startConversation])

  const handleSelectSession = useCallback(async (id: string) => {
    await loadSession(id)
  }, [loadSession])

  // Arriving from an entry: note which one, and drop the route state so that
  // Back or a reload does not ask again.
  useEffect(() => {
    const state = location.state as ChatRouteState | null
    if (!entriesLoaded || !(state?.talkAbout || state?.entryContent) || handledArrival.current === state) return
    handledArrival.current = state
    navigate('/chat', { replace: true, state: null })
    usePendingEntryStore.getState().setPendingEntry(entryIdFromState(state))
  }, [location.state, entriesLoaded, navigate])

  // Open the conversation about that entry once a provider is ready, which may
  // be on a later visit. A new one opens with a message; one being continued
  // waits for the writer.
  useEffect(() => {
    if (!pendingEntryId || !ready || !loaded || !entriesLoaded) return
    const entryId = usePendingEntryStore.getState().takePendingEntry()
    const entry = useJournalStore.getState().entries.find((e) => e.id === entryId)
    if (!entry) return
    void (async () => {
      const { id, created } = await openConversationForEntry(entry)
      const active = useChatStore.getState().activeSession
      if (created && active?.id === id) await handleSend(talkAboutMessage(active.entryContext?.title ?? entryTitle(entry)))
    })().catch((e) => console.error('[ChatView] Could not open the conversation about an entry:', e))
  }, [pendingEntryId, ready, loaded, entriesLoaded, openConversationForEntry, handleSend])

  const isStreaming = activeSession?.messages.some((m) => m.streaming) ?? false

  return (
    <div className="flex flex-1 overflow-hidden relative">
      <ChatSessionPanel
        collapsed={sessionPanelCollapsed}
        onToggle={toggleSessionPanel}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelect={handleSelectSession}
        onCreate={handleNewSession}
        onRename={(id, title) => updateSessionTitle(id, title)}
        onDelete={(id) => deleteSession(id)}
        generatingTitleId={generatingTitleId}
      />

      {/* Chat area with its own header */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <MainHeader title="Chat">
          {activeSession && (
            <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
              {activeSession.messages.length} messages
            </span>
          )}
          {showTokenUsage && activeSession?.usage && (
            <span
              title={`Estimated tokens billed for this conversation, cache-adjusted (reads ~0.1×, writes ~1.25×). Raw: ${usageBreakdown(activeSession.usage)}`}
              style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}
            >
              {formatUsage(activeSession.usage)}
            </span>
          )}
        </MainHeader>

        <ChatMessageList
          session={activeSession}
          ready={ready}
          provider={llmConfig.provider}
          onNewSession={handleNewSession}
          onRetry={retry}
          scrollContainerRef={scrollContainerRef}
          onScroll={handleScroll}
          messagesEndRef={messagesEndRef}
        />

        {/* Input pinned below scroll area */}
        {activeSession && (
          <div style={{ padding: '0 44px' }}>
            <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto' }}>
              <ChatInput
                value={draft}
                onChange={(text) => setDraft(activeSession.id, text)}
                onSend={(text) => { setDraft(activeSession.id, ''); void handleSend(text) }}
                disabled={!ready || isStreaming}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
