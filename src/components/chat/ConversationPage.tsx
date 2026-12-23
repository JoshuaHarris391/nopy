import { useEffect, useRef, useState } from 'react'
import { useChatStore } from '../../stores/chatStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { conversationTitle } from '../../utils/conversationTitle'
import { formatUsage, usageBreakdown } from '../../utils/formatUsage'
import type { LlmConfig } from '../../services/llm'
import type { LocalModel } from '../../hooks/useLocalModels'
import type { ChatSession } from '../../types/chat'
import { ChatInput } from './ChatInput'
import { ChatMessageList } from './ChatMessageList'
import { SetupLine } from './CompanionSetup'
import { ConversationHead } from './ConversationHead'
import { ConversationMenu } from './ConversationMenu'
import { ReadingStrip } from './ReadingStrip'
import { WayBack } from './WayBack'
import type { useChatScroll } from './useChatScroll'

/** Over how many pixels of scrolling the words begin to fade under the bar: the fade's own height. */
const TOP_FADE = 44

/**
 * One conversation, with nothing around it: a way back, the words, and a place
 * to write. AppShell leaves out the sidebar and the bottom bar here.
 */
export function ConversationPage({ session, ready, llmConfig, localModels, scroll, onSend, onRetry }: {
  /** Null until it is open. */
  session: ChatSession | null
  /** Whether a provider is set up. Without one the conversation can only be read. */
  ready: boolean
  llmConfig: LlmConfig
  localModels: LocalModel[]
  scroll: ReturnType<typeof useChatScroll>
  onSend: (text: string) => void
  onRetry: () => void
}) {
  const { scrollContainerRef, headRef, handleScroll } = scroll
  const draft = useChatStore((s) => (session && s.drafts[session.id]) || '')
  const setDraft = useChatStore((s) => s.setDraft)
  const updateSessionTitle = useChatStore((s) => s.updateSessionTitle)
  const deleteSession = useChatStore((s) => s.deleteSession)
  const [renaming, setRenaming] = useState(false)

  const pageRef = useRef<HTMLDivElement>(null)
  const wordsRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Opening a conversation puts the cursor in the message box. Without a
  // provider there is none, so focus goes to the conversation itself.
  const openId = session?.id
  useEffect(() => {
    if (openId && !ready && document.activeElement === document.body) pageRef.current?.focus()
  }, [openId, ready])

  const focusAfterRename = useRef(false)
  useEffect(() => {
    if (renaming || !focusAfterRename.current) return
    focusAfterRename.current = false
    const box = inputRef.current
    ;(box && !box.disabled ? box : pageRef.current)?.focus()
  }, [renaming])

  const rename = () => {
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
    setRenaming(true)
  }

  // Straight to the style: a render for every step of the wheel would be too many.
  const onScroll = () => {
    const top = scrollContainerRef.current?.scrollTop ?? 0
    wordsRef.current?.style.setProperty('--scrolled', String(Math.min(1, Math.max(0, top / TOP_FADE))))
    handleScroll()
  }

  return (
    <div ref={pageRef} tabIndex={-1} className="conversation">
      <header className="conversation-bar">
        <WayBack />
        {session && (
          <ConversationMenu
            title={conversationTitle(session.title)}
            about={<About session={session} />}
            style={{ color: 'var(--sage-text)' }}
            onRename={rename}
            onDelete={() => void deleteSession(session.id)}
          />
        )}
      </header>
      {/* Room for the notices that NoticeStack shows here, as under a MainHeader. */}
      <div aria-hidden className="notice-space" />

      {/* What the companion reads. */}
      {session && ready && <ReadingStrip session={session} draft={draft} llmConfig={llmConfig} localModels={localModels} />}

      <div ref={wordsRef} className="conversation-words">
        <div ref={scrollContainerRef} onScroll={onScroll} className="conversation-scroll">
          {session && (
            <div className="conversation-column">
              <ConversationHead
                ref={headRef}
                session={session}
                renaming={renaming}
                onRename={(name) => void updateSessionTitle(session.id, name)}
                onRenameEnd={(byKeyboard) => { focusAfterRename.current = byKeyboard; setRenaming(false) }}
              />
              <ChatMessageList session={session} ready={ready} onRetry={onRetry} />
            </div>
          )}
        </div>
      </div>

      {session && (
        <div className="conversation-foot">
          <div className="conversation-column">
            {ready ? (
              <ChatInput
                inputRef={inputRef}
                conversationId={session.id}
                value={draft}
                onChange={(text) => setDraft(session.id, text)}
                onSend={(text) => { setDraft(session.id, ''); onSend(text) }}
                disabled={session.messages.some((m) => m.streaming)}
              />
            ) : <SetupLine />}
          </div>
        </div>
      )}
    </div>
  )
}

/** What the menu says about a conversation: how long it is and, if the writer asked for it, what it has used. */
function About({ session: { messages, usage } }: { session: ChatSession }) {
  const showTokenUsage = useSettingsStore((s) => s.showTokenUsage)
  return (
    <>
      <p>{messages.length} {messages.length === 1 ? 'message' : 'messages'}</p>
      {showTokenUsage && usage && (
        <p title={`Estimated tokens billed for this conversation, cache-adjusted (reads ~0.1×, writes ~1.25×). Raw: ${usageBreakdown(usage)}`}>
          {formatUsage(usage)}
        </p>
      )}
    </>
  )
}
