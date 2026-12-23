import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { UNNAMED } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { titleFromFirstMessage } from '../../services/conversationLinks'
import { conversationTitle } from '../../utils/conversationTitle'
import { momentInWords } from '../../utils/dayInWords'
import { entryInWords } from '../../utils/entryTitle'
import type { ChatSession } from '../../types/chat'
import type { JournalEntry } from '../../types/journal'
import { RenameField } from './RenameField'

/** The entry a conversation is about, as words to follow "about", and its address when it can be opened. */
function entryOf(session: ChatSession, entries: JournalEntry[], loaded: boolean): { words: string; to?: string } | null {
  if (session.entryId) {
    const entry = entries.find((e) => e.id === session.entryId)
    if (entry) return { words: entryInWords(entry, new Date()), to: `/journal/${entry.id}` }
    return loaded ? { words: 'an entry that was deleted' } : null
  }
  // An older conversation, whose entry nopy could not find in the journal.
  const { entryContext, entryContextRef } = session
  if (entryContext?.date) return { words: entryInWords({ title: entryContext.title, createdAt: entryContext.date }, new Date()) }
  const name = entryContext?.title || (entryContextRef && titleFromFirstMessage(session))
  return name ? { words: `“${name}”` } : null
}

/**
 * The conversation's name, when it began and what it is about. It is the first
 * thing in the page that scrolls, like a title in a notebook.
 */
export function ConversationHead({ ref, session, renaming, onRename, onRenameEnd }: {
  ref: Ref<HTMLDivElement>
  session: ChatSession
  renaming: boolean
  onRename: (name: string) => void
  onRenameEnd: (byKeyboard: boolean) => void
}) {
  const entries = useJournalStore((s) => s.entries)
  const entriesLoaded = useJournalStore((s) => s.loaded)
  const title = conversationTitle(session.title)
  const unnamed = session.title === UNNAMED && !session.namedByWriter
  const moment = momentInWords(session.createdAt)
  const entry = entryOf(session, entries, entriesLoaded)
  const about = entry && (entry.to
    ? <Link to={entry.to} className="conversation-entry nopy-focus">{entry.words}</Link>
    : entry.words)

  return (
    <div ref={ref} className="conversation-head">
      {/* Without a name yet its place is kept, so nothing moves when it arrives. */}
      <h1>
        {renaming
          ? <RenameField title={title} onSave={onRename} onClose={onRenameEnd} style={{ font: 'inherit' }} />
          : unnamed ? <span className="sr-only">{UNNAMED}</span> : title}
      </h1>
      <p>
        {moment && moment[0].toUpperCase() + moment.slice(1)}
        {about && <>{moment ? ', about ' : 'About '}{about}</>}
      </p>
    </div>
  )
}
