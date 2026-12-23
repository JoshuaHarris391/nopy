import { useEffect, useRef, useState, type RefObject } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { NEW_CONVERSATION, useChatStore } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { aboutEntry } from '../../services/conversationLinks'
import { lastWrittenAt, writtenConversations } from '../../services/lastSaid'
import { conversationTitle } from '../../utils/conversationTitle'
import { stretchInWords, withinStretchInWords } from '../../utils/dayInWords'
import type { ChatSessionMeta } from '../../types/chat'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import type { LlmConfig } from '../../services/llm'
import type { LocalModel } from '../../hooks/useLocalModels'
import { ChatInput } from './ChatInput'
import { CompanionSetup, ReadsLink } from './CompanionSetup'
import { ConversationMenu } from './ConversationMenu'
import { ReadingLine } from './ReadingLine'
import { RenameField } from './RenameField'
import { useShownRow } from './useShownRow'

/**
 * The page called Conversations: a box that starts one, and all of them, the
 * one last written in first, each with what the writer said last. Opening the
 * page sends nothing and changes nothing.
 */
export function CompanionPage({ ready, llmConfig, localModels, onOpen, onStart, onBackToEntry, cameFromRef }: {
  /** Whether a provider is set up. Without one, conversations can only be read. */
  ready: boolean
  llmConfig: LlmConfig
  localModels: LocalModel[]
  onOpen: (id: string) => void
  /** The writer sends the first words of a new conversation. The caller clears them once they are sent. */
  onStart: (text: string) => void
  /** Given when an entry waits for a provider. */
  onBackToEntry?: () => void
  /** The conversation the writer was in just before, so the keyboard carries on from it. */
  cameFromRef: RefObject<string | null>
}) {
  const loaded = useChatStore((s) => s.loaded)
  const sessions = useChatStore((s) => s.sessions)
  const updateSessionTitle = useChatStore((s) => s.updateSessionTitle)
  const deleteSession = useChatStore((s) => s.deleteSession)
  const draft = useChatStore((s) => s.drafts[NEW_CONVERSATION] ?? '')
  const setDraft = useChatStore((s) => s.setDraft)
  const written = writtenConversations(sessions)
  const noPointer = useMediaQuery('(hover: none)')
  const { shownRow, rowProps, onOpenChange } = useShownRow()
  const [renaming, setRenaming] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded)

  const pageRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  /** The button that opens each conversation. */
  const openButtonsRef = useRef(new Map<string, HTMLButtonElement>())
  const openButtonRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) openButtonsRef.current.set(id, el)
    else openButtonsRef.current.delete(id)
  }

  // Arriving puts the cursor in the box, so that the writer can start. After a
  // conversation, whose page took its arrow with it, they carry on from there.
  const arrived = useRef(false)
  useEffect(() => {
    if (!loaded || arrived.current) return
    arrived.current = true
    const cameFrom = cameFromRef.current
    cameFromRef.current = null
    const row = cameFrom ? openButtonsRef.current.get(cameFrom) : undefined
    // The page has just been put back where the writer left it.
    ;(row ?? boxRef.current ?? (cameFrom ? pageRef.current : null))?.focus({ preventScroll: true })
  }, [loaded, cameFromRef])

  /** The row to focus once its rename field has closed. */
  const focusAfterRename = useRef<string | null>(null)
  useEffect(() => {
    if (renaming || !focusAfterRename.current) return
    openButtonsRef.current.get(focusAfterRename.current)?.focus()
    focusAfterRename.current = null
  }, [renaming])

  // Deleting is asynchronous, so the focused button disappears a moment after
  // the question closes. Move on from it then, unless the writer already has.
  const focusAfterDelete = useRef<{ deleted: string; next: string | undefined } | null>(null)
  useEffect(() => {
    const target = focusAfterDelete.current
    if (!target || sessions.some((s) => s.id === target.deleted)) return
    focusAfterDelete.current = null
    if (document.activeElement !== document.body) return
    const next = target.next ? openButtonsRef.current.get(target.next) : undefined
    ;(next ?? boxRef.current ?? pageRef.current)?.focus()
  }, [sessions])

  const handleDelete = (id: string) => {
    const at = written.findIndex((s) => s.id === id)
    focusAfterDelete.current = { deleted: id, next: (written[at + 1] ?? written[at - 1])?.id }
    void deleteSession(id)
  }

  const nameField = ({ id, title }: ChatSessionMeta) => renaming === id && (
    <RenameField
      title={conversationTitle(title)}
      onSave={(name) => void updateSessionTitle(id, name)}
      onClose={(byKeyboard) => {
        if (byKeyboard) focusAfterRename.current = id
        setRenaming(null)
      }}
      style={{ font: 'inherit' }}
    />
  )
  const menu = ({ id, title }: ChatSessionMeta) => renaming !== id && (
    <ConversationMenu
      title={conversationTitle(title)}
      shown={noPointer || shownRow === id}
      onOpenChange={(open) => onOpenChange(id, open)}
      onRename={() => setRenaming(id)}
      onDelete={() => handleDelete(id)}
      style={{ width: 24 }}
    />
  )

  return (
    <>
      <MainHeader width="reading" title="Conversations">
        {!ready && <ReadsLink />}
      </MainHeader>
      <PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>
        {loaded && (
          <div ref={pageRef} tabIndex={-1} className="conversations" style={{ outline: 'none' }}>
            {ready ? (
              <div className="conversation-start">
                <ChatInput inputRef={boxRef} value={draft} onChange={(text) => setDraft(NEW_CONVERSATION, text)} onSend={onStart} />
                <ReadingLine session={null} draft={draft} llmConfig={llmConfig} localModels={localModels} />
              </div>
            ) : <CompanionSetup onBackToEntry={onBackToEntry} />}
            {ready && written.length === 0 && (
              <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', lineHeight: 1.6, color: 'var(--sage-text)' }}>
                The companion replies to what you write. Your conversations will be listed here.
              </p>
            )}
            {inStretches(written).map(({ stretch, conversations }) => (
              <section key={stretch} aria-label={stretch} className="conversation-stretch">
                <h3>{stretch}</h3>
                <ul>
                  {conversations.map((conversation) => {
                    const { id } = conversation
                    const title = conversationTitle(conversation.title)
                    const when = <span className="conversation-row-when">{withinStretchInWords(lastWrittenAt(conversation))}</span>
                    const said = <Said conversation={conversation} />
                    return (
                      <li key={id} className={`conversation-row${shownRow === id ? ' conversation-row--shown' : ''}`} {...rowProps(id)}>
                        {renaming === id ? (
                          <div className="conversation-row-open">
                            <span className="conversation-row-top">
                              <span className="conversation-row-name">{nameField(conversation)}</span>
                              {when}
                            </span>
                            {said}
                          </div>
                        ) : (
                          <button ref={openButtonRef(id)} type="button" className="nopy-focus conversation-row-open cursor-pointer" onClick={() => onOpen(id)}>
                            <span className="conversation-row-top">
                              <span className="conversation-row-name truncate" title={title}>{title}</span>{' '}
                              {when}
                            </span>{' '}
                            {said}
                          </button>
                        )}
                        <div className="conversation-row-menu">{menu(conversation)}</div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </PageBody>
    </>
  )
}

/** What the writer last said, or, when they have said nothing yet, the entry it is about. As text, whatever is in it. */
function Said({ conversation: { entryId, lastSaid } }: { conversation: ChatSessionMeta }) {
  const entries = useJournalStore((s) => s.entries)
  const loaded = useJournalStore((s) => s.loaded)
  // While it is not known yet, nothing is said about it.
  const about = lastSaid === null ? aboutEntry({ entryId, messages: [] }, entries, loaded) : null
  return <span className="conversation-row-said">{lastSaid ? `You: ${lastSaid.text}` : about && `About ${about.words}`}</span>
}

/** Today, yesterday, and then by month. Newest first, so each is one run. */
function inStretches(conversations: ChatSessionMeta[]): { stretch: string; conversations: ChatSessionMeta[] }[] {
  const groups: { stretch: string; conversations: ChatSessionMeta[] }[] = []
  for (const conversation of conversations) {
    const stretch = stretchInWords(lastWrittenAt(conversation))
    const group = groups.find((g) => g.stretch === stretch)
    if (group) group.conversations.push(conversation)
    else groups.push({ stretch, conversations: [conversation] })
  }
  return groups
}
