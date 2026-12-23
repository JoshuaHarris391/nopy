import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { useChatStore } from '../../stores/chatStore'
import { conversationTitle } from '../../utils/conversationTitle'
import { dayInWords, momentInWords, monthInWords } from '../../utils/dayInWords'
import type { ChatSessionMeta } from '../../types/chat'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import { CompanionSetup, ReadsLink } from './CompanionSetup'
import { ConversationMenu } from './ConversationMenu'
import { RenameField } from './RenameField'
import { useShownRow } from './useShownRow'
import { lastWords, writtenConversations } from './whereLeftOff'

type LastWords = ReturnType<typeof lastWords>

/**
 * What a conversation stopped at. Undefined until something has been read.
 * Reading does not open the conversation and saves nothing.
 */
function useLastWords(conversation: ChatSessionMeta | undefined): LastWords | undefined {
  const id = conversation?.id
  const [read, setRead] = useState<{ id: string; words: LastWords }>()
  useEffect(() => {
    if (!id) return
    let current = true
    useChatStore.getState().getSession(id)
      .then((session) => session && lastWords(session))
      .catch((e) => { console.error('[CompanionPage] Could not read the last conversation:', e); return null })
      .then((words) => { if (current) setRead({ id, words }) })
    return () => { current = false }
    // A reply that ends while the page is open changes the date.
  }, [id, conversation?.updatedAt])
  // Another conversation takes the card's place: no words until its own are here.
  return read && read.id !== id ? null : read?.words
}

/**
 * The companion's page: where the writer left off, and past conversations by
 * month. Opening it sends nothing and changes nothing.
 */
export function CompanionPage({ ready, onOpen, onNew, onBackToEntry, cameFromRef }: {
  /** Whether a provider is set up. Without one, conversations can only be read. */
  ready: boolean
  onOpen: (id: string) => void
  onNew: () => void
  /** Given when an entry waits for a provider. */
  onBackToEntry?: () => void
  /** The conversation the writer was in just before, so the keyboard carries on from it. */
  cameFromRef: RefObject<string | null>
}) {
  const loaded = useChatStore((s) => s.loaded)
  const sessions = useChatStore((s) => s.sessions)
  const updateSessionTitle = useChatStore((s) => s.updateSessionTitle)
  const deleteSession = useChatStore((s) => s.deleteSession)
  const written = writtenConversations(sessions)
  const latest = ready ? written.at(0) : undefined
  const past = latest ? written.slice(1) : written
  const words = useLastWords(latest)
  const settled = loaded && (!latest || words !== undefined)

  const noPointer = useMediaQuery('(hover: none)')
  const { shownRow, rowProps, onOpenChange } = useShownRow()
  const [renaming, setRenaming] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, settled)

  const pageRef = useRef<HTMLDivElement>(null)
  const newButtonRef = useRef<HTMLButtonElement>(null)
  /** The button that opens each conversation. */
  const openButtonsRef = useRef(new Map<string, HTMLButtonElement>())
  const openButtonRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) openButtonsRef.current.set(id, el)
    else openButtonsRef.current.delete(id)
  }

  // The way back took its arrow with it. Carry on from the conversation just left.
  useEffect(() => {
    if (!settled || !cameFromRef.current) return
    if (document.activeElement === document.body) {
      const button = openButtonsRef.current.get(cameFromRef.current) ?? newButtonRef.current ?? pageRef.current
      // The page has just been put back where the writer left it.
      button?.focus({ preventScroll: true })
    }
    cameFromRef.current = null
  }, [settled, cameFromRef])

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
    ;(next ?? newButtonRef.current ?? pageRef.current)?.focus()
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
    />
  )

  return (
    <>
      <MainHeader width="reading" title="Companion">
        <ReadsLink />
        {ready && <Button ref={newButtonRef} className="nopy-focus" onClick={onNew}>New conversation</Button>}
      </MainHeader>
      <PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>
        {settled && (
          <div ref={pageRef} tabIndex={-1} style={{ outline: 'none' }}>
            {!ready && <CompanionSetup onBackToEntry={onBackToEntry} />}
            {ready && !latest && (
              <EmptyState
                title="Start a conversation"
                description="The companion replies to what you write."
                action={<Button className="nopy-focus" onClick={onNew}>New conversation</Button>}
              />
            )}
            {latest && (
              <LeftOff
                key={latest.id}
                conversation={latest}
                words={words}
                nameField={nameField(latest)}
                menu={menu(latest)}
                rowProps={rowProps(latest.id)}
                continueRef={openButtonRef(latest.id)}
                onContinue={() => onOpen(latest.id)}
              />
            )}
            {byMonth(past).map(({ month, conversations }) => (
              <section key={month} aria-label={month} style={{ marginTop: 32 }}>
                <h3 style={{ marginBottom: 4, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 400, color: 'var(--sage-text)' }}>
                  {month}
                </h3>
                <ul>
                  {conversations.map((conversation) => {
                    const { id, updatedAt } = conversation
                    const title = conversationTitle(conversation.title)
                    const day = <span className="conversation-row-day">{dayInWords(updatedAt)}</span>
                    return (
                      <li key={id} className="conversation-row" {...rowProps(id)}>
                        {renaming === id ? (
                          <div className="conversation-row-open">
                            <div className="conversation-row-name">{nameField(conversation)}</div>
                            {day}
                          </div>
                        ) : (
                          <button ref={openButtonRef(id)} type="button" className="nopy-focus conversation-row-open cursor-pointer" onClick={() => onOpen(id)}>
                            <span className="conversation-row-name truncate" title={title}>{title}</span>{' '}
                            {day}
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

/** Newest first, so each month is one run. */
function byMonth(conversations: ChatSessionMeta[]): { month: string; conversations: ChatSessionMeta[] }[] {
  const groups: { month: string; conversations: ChatSessionMeta[] }[] = []
  for (const conversation of conversations) {
    const month = monthInWords(conversation.updatedAt)
    const group = groups.find((g) => g.month === month)
    if (group) group.conversations.push(conversation)
    else groups.push({ month, conversations: [conversation] })
  }
  return groups
}

/** The conversation last written in, with the words it stopped at. */
function LeftOff({ conversation, words, nameField, menu, rowProps, continueRef, onContinue }: {
  conversation: ChatSessionMeta
  words: LastWords | undefined
  /** Stands in for the name while it is being changed. */
  nameField: ReactNode
  menu: ReactNode
  rowProps: ReturnType<ReturnType<typeof useShownRow>['rowProps']>
  continueRef: (el: HTMLButtonElement | null) => void
  onContinue: () => void
}) {
  const moment = momentInWords(conversation.updatedAt)
  return (
    <section
      aria-label="Where you left off"
      {...rowProps}
      style={{ position: 'relative', padding: '28px 32px', background: 'var(--warm-cream)', borderRadius: 'var(--radius-surface)' }}
    >
      <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', lineHeight: 1.5, color: 'var(--sage-text)' }}>
        Where you left off{moment && `, ${moment}`}
      </p>
      <h3 style={{ marginTop: 14, fontFamily: 'var(--font-display)', fontSize: 'var(--text-h2)', fontWeight: 600, lineHeight: 1.3, color: 'var(--ink)', overflowWrap: 'anywhere' }}>
        {nameField || conversationTitle(conversation.title)}
      </h3>
      {words?.text && (
        <p
          style={{
            marginTop: 14, fontSize: 'var(--text-body)', lineHeight: 1.6, color: 'var(--manuscript)', overflowWrap: 'anywhere',
            ...(words.from === 'companion' ? { fontFamily: 'var(--font-agent)', fontStyle: 'italic' } : { fontFamily: 'var(--font-body)' }),
          }}
        >
          “{words.text}”
        </p>
      )}
      <Button ref={continueRef} variant="secondary" className="nopy-focus" style={{ marginTop: 20 }} onClick={onContinue}>Continue</Button>
      <div style={{ position: 'absolute', top: 12, right: 12 }}>{menu}</div>
    </section>
  )
}
