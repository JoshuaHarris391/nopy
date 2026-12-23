import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { UNNAMED } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { aboutEntry } from '../../services/conversationLinks'
import { conversationTitle } from '../../utils/conversationTitle'
import { momentInWords } from '../../utils/dayInWords'
import type { ChatSession } from '../../types/chat'
import { RenameField } from './RenameField'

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
  const entry = aboutEntry(session, entries, entriesLoaded)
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
