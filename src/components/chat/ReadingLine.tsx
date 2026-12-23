import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { format, isThisYear } from 'date-fns'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { hydrateEntryContext } from '../../services/chatPersistence'
import { recentEntries, type PromptPart } from '../../services/contextAssembler'
import { currentEntryContext, isOpeningByNopy, titleFromFirstMessage } from '../../services/conversationLinks'
import { serverAddress, textDestination } from '../../services/textDestination'
import { Popover } from '../ui/Popover'
import { messagesLeftOut, readingFor, useSources } from './companionPrompt'
import { conversationInWords, deletedTitle, entryName, readingSentence, recentInWords, type Reading } from './readingWords'
import type { LlmConfig } from '../../services/llm'
import type { LocalModel } from '../../hooks/useLocalModels'
import type { ChatEntryContext, ChatSession } from '../../types/chat'
import type { PsychologicalProfile } from '../../types/profile'

const TITLE = 'What goes with your words'

const NO_ENTRY = { context: null, ref: null, readFile: false }

/** The conversation's entry as the next message will carry it. Undefined while its file is being read. */
function useEntryContext(session: ChatSession | null): ChatEntryContext | null | undefined {
  const entries = useJournalStore((s) => s.entries)
  const journalPath = useSettingsStore((s) => s.journalPath)
  const { context, ref, readFile } = session ? currentEntryContext(session, entries) : NO_ENTRY
  const file = readFile ? ref : null
  const [read, setRead] = useState<{ file: string; context: ChatEntryContext | null } | null>(null)
  useEffect(() => {
    if (!file) return
    let left = false
    void hydrateEntryContext(file, journalPath).catch(() => null).then((found) => { if (!left) setRead({ file, context: found }) })
    return () => { left = true }
  }, [file, journalPath])
  const waiting = !!file && read?.file !== file
  // `context` is a new object each time an edited entry is looked at.
  const { id, title, content, date } = (file ? read?.context : context) ?? {}
  return useMemo(() => {
    if (waiting) return undefined
    return title === undefined || content === undefined ? null : { id, title, content, date }
  }, [waiting, id, title, content, date])
}

/**
 * One line under the message box: what the next message will carry, and where
 * it goes. Pressing it shows every name. All of it comes from the code that
 * builds the prompt (`companionPrompt`), and follows every change to it.
 *
 * It fills whatever column it is put in.
 */
export function ReadingLine({ session, draft, llmConfig, localModels }: {
  /** Null when these words will start one. */
  session: ChatSession | null
  /** What is in the message box: a long message leaves less room for older ones. */
  draft: string
  llmConfig: LlmConfig
  localModels: LocalModel[]
}) {
  const sources = useSources(llmConfig, localModels)
  const entryContext = useEntryContext(session)
  // Both go through everything the companion reads, so not on every key press.
  const { parts, tokens } = useMemo(() => readingFor(entryContext ?? null, sources), [entryContext, sources])
  const { entries, journalIndexLimit, profile } = sources
  const recent = useMemo(() => recentEntries(entries, journalIndexLimit).length, [entries, journalIndexLimit])
  // The opening message nopy writes is the first to go, and is not on the page to be counted.
  const older = session && Math.max(0, messagesLeftOut(session, draft, tokens, sources) - (isOpeningByNopy(session) ? 1 : 0))
  const loaded = [useProfileStore((s) => s.loaded), useContextStore((s) => s.loaded), useJournalStore((s) => s.loaded)].every(Boolean)

  const reading: Reading = { entry: entryContext ? 'read' : session?.entryId ? 'deleted' : null, parts, recent, older }
  const { reads, noRoom } = readingSentence(reading)
  const destination = textDestination(llmConfig.provider, llmConfig.localBaseUrl, 'the address in Settings')

  return (
    <div className="reading-line" role="group" aria-label="What the companion reads">
      {loaded && entryContext !== undefined && (
        <>
          <Popover
            label={TITLE}
            onOpenChange={(open) => { if (!open) keepWritersPlace() }}
            // Short enough to open above the line in any window, so the line stays in view.
            style={{ width: 440, maxHeight: 'min(520px, calc(100vh - 150px))', padding: '20px 24px' }}
            trigger={(button) => (
              <button {...button} type="button" className="reading-line-button nopy-focus">
                {reads}
                {noRoom && <> · <span className="reading-line-no-room">{noRoom}</span></>}
              </button>
            )}
          >
            {() => (
              <ReadingPanel
                session={session} reading={reading} entryContext={entryContext} profile={profile} destination={destination}
                address={llmConfig.provider === 'local' && destination ? serverAddress(llmConfig.localBaseUrl) : null}
              />
            )}
          </Popover>
          <span>{destination ? `Sent to ${destination}` : 'Stays on this computer'}</span>
        </>
      )}
    </div>
  )
}

/**
 * Called as the panel closes, when it has just given focus back. If that was to
 * the message box, a press on the page around it does not take it away again.
 */
function keepWritersPlace() {
  const from = document.activeElement
  if (!(from instanceof HTMLTextAreaElement)) return
  requestAnimationFrame(() => {
    if (document.activeElement !== from && document.activeElement?.contains(from)) from.focus({ preventScroll: true })
  })
}

/** Every name behind the sentence. */
function ReadingPanel({ session, reading, entryContext, profile, destination, address }: {
  session: ChatSession | null
  reading: Reading
  entryContext: ChatEntryContext | null
  profile: PsychologicalProfile | null
  destination: string | null
  /** Where the local server is, when it is another machine. */
  address: string | null
}) {
  const { entry, parts, recent, older } = reading
  const read = parts.filter((p) => p.fits)
  const tooLong = parts.filter((p) => !p.fits)
  const notes = read.filter((p) => p.kind === 'note')
  const written = profile && new Date(profile.createdAt ?? profile.updatedAt)
  const recentWords = recentInWords(recent)

  return (
    <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', lineHeight: 1.6 }}>
      <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 600, lineHeight: 1.4, color: 'var(--ink)', marginBottom: 14 }}>
        {TITLE}
      </h2>
      <dl>
        {entryContext && (
          <Row name="This entry">
            {session?.entryId
              ? <Name to={`/journal/${session.entryId}`}>{entryName(entryContext.title, entryContext.date)}</Name>
              : <span>{entryName(entryContext.title, entryContext.date)}</span>}
          </Row>
        )}
        {session && entry === 'deleted' && <DeletedEntry title={deletedTitle(titleFromFirstMessage(session))} />}
        {written && read.some((p) => p.kind === 'profile') && (
          <Row name="Your profile">
            <Name to="/profile">{format(written, isThisYear(written) ? 'd MMMM' : 'd MMMM yyyy')}</Name>
          </Row>
        )}
        {notes.length > 0 && (
          <Row name="Notes">{notes.map((note) => <Name key={note.id} to="/context">{note.title}</Name>)}</Row>
        )}
        {read.some((p) => p.kind === 'index') && (
          <Row name="Recent entries">
            <Name to="/journal/list">{recentWords.which}</Name>
            <span className="reading-panel-aside">{recentWords.what}</span>
          </Row>
        )}
        {older !== null && <Row name="This conversation"><span>{conversationInWords(older)}</span></Row>}
        {tooLong.length > 0 && (
          <Row name="No room for" className="reading-panel-no-room">{tooLong.map((part) => <TooLong key={part.id} part={part} />)}</Row>
        )}
        <Row name="Sent to">
          <span>{destination ?? 'Nowhere. It stays on this computer.'}</span>
          {address && <span className="reading-panel-aside">{address}</span>}
        </Row>
      </dl>
      <Link to="/context" className="nopy-focus" style={{ display: 'inline-block', marginTop: 4, color: 'var(--forest-text)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
        Change what nopy reads
      </Link>
    </div>
  )
}

function DeletedEntry({ title }: { title: string | null }) {
  return (
    <Row name="This entry">
      <span>{title ?? 'An entry that was deleted'}</span>
      <span className="reading-panel-aside">{title ? 'Deleted, so not read' : 'Not read'}</span>
    </Row>
  )
}

function TooLong({ part: { kind, title } }: { part: PromptPart }) {
  if (kind === 'profile') return <Name to="/profile">Your profile</Name>
  if (kind === 'index') return <Name to="/journal/list">Recent entries</Name>
  return <Name to="/context">{title}</Name>
}

function Row({ name, className = '', children }: { name: string; className?: string; children: ReactNode }) {
  return (
    <div className={`reading-panel-row ${className}`}>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Name({ to, children }: { to: string; children: string }) {
  return <Link to={to} className="nopy-focus">{children}</Link>
}
