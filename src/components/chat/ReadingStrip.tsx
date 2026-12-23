import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, isThisYear } from 'date-fns'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { hydrateEntryContext } from '../../services/chatPersistence'
import { recentEntries, type PromptPart } from '../../services/contextAssembler'
import { currentEntryContext, titleFromFirstMessage } from '../../services/conversationLinks'
import { entryInWords } from '../../utils/entryTitle'
import { pageColumn } from '../ui/pageWidth'
import { messagesLeftOut, readingFor, useSources } from './companionPrompt'
import type { LlmConfig } from '../../services/llm'
import type { LocalModel } from '../../hooks/useLocalModels'
import type { ChatEntryContext, ChatSession } from '../../types/chat'

interface ReadingStripProps {
  session: ChatSession
  /** What is in the message box: a long message leaves less room for older ones. */
  draft: string
  llmConfig: LlmConfig
  localModels: LocalModel[]
}

/** The conversation's entry as the next message will carry it. */
function useEntryContext(session: ChatSession): ChatEntryContext | null {
  const entries = useJournalStore((s) => s.entries)
  const journalPath = useSettingsStore((s) => s.journalPath)
  const { context, ref, readFile } = currentEntryContext(session, entries)
  const file = readFile ? ref : null
  const [read, setRead] = useState<{ file: string; context: ChatEntryContext | null } | null>(null)
  useEffect(() => {
    if (!file) return
    let left = false
    void hydrateEntryContext(file, journalPath).then((found) => { if (!left) setRead({ file, context: found }) })
    return () => { left = true }
  }, [file, journalPath])
  // `context` is a new object each time an edited entry is looked at.
  const now = file ? (read?.file === file ? read.context : null) : context
  const { id, title, content, date } = now ?? {}
  return useMemo(
    () => (title === undefined || content === undefined ? null : { id, title, content, date }),
    [id, title, content, date],
  )
}

/** The entry's name standing alone: its title without the quotes, or "Today’s entry". */
function entryName({ title, date }: ChatEntryContext): string {
  const words = entryInWords({ title, createdAt: date ?? '' }, new Date())
  return words.startsWith('“') ? title.trim() : words[0].toUpperCase() + words.slice(1)
}

/**
 * What the next message will carry, under the header. It comes from the code
 * that builds the prompt (`companionPrompt`), and follows every change to it.
 */
export function ReadingStrip({ session, draft, llmConfig, localModels }: ReadingStripProps) {
  const sources = useSources(llmConfig, localModels)
  const entryContext = useEntryContext(session)
  const { parts, tokens } = useMemo(() => readingFor(entryContext, sources), [entryContext, sources])
  const older = messagesLeftOut(session, draft, tokens, sources)
  const ready = [useProfileStore((s) => s.loaded), useContextStore((s) => s.loaded), useJournalStore((s) => s.loaded)].every(Boolean)
  const { entries, profile, journalIndexLimit } = sources

  const partLink = ({ kind, id, title }: PromptPart) => {
    if (kind === 'profile') {
      const date = profile && new Date(profile.createdAt ?? profile.updatedAt)
      return <Source key={id} to="/profile" name={date ? `Profile, ${format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy')}` : 'Profile'} />
    }
    if (kind === 'index') {
      const count = recentEntries(entries, journalIndexLimit).length
      return <Source key={id} to="/journal/list" name={count === 1 ? '1 recent entry' : `${count} recent entries`} />
    }
    return <Source key={id} to="/context" name={title} />
  }

  const read = parts.filter((p) => p.fits)
  const tooLong = parts.filter((p) => !p.fits)
  const inJournal = !!session.entryId && !!entryContext
  const deleted = session.entryId && !entryContext ? titleFromFirstMessage(session) ?? 'the entry' : null
  const nothing = !entryContext && read.length === 0

  return (
    <div className="reading-strip chat-frame" role="group" aria-label="What the companion reads">
      {ready && (
        <div style={pageColumn('reading')}>
          <div className="reading-strip-line">
            <span>{nothing ? 'Reading only this conversation' : 'Reading:'}</span>
            {entryContext && <Source to={inJournal ? `/journal/${session.entryId}` : undefined} name={entryName(entryContext)} />}
            {read.map(partLink)}
            <Link to="/context" className="nopy-focus" aria-label="Change what the companion reads" style={{ color: 'var(--forest-text)', textDecoration: 'underline' }}>
              Change
            </Link>
          </div>
          {(tooLong.length > 0 || older > 0) && (
            <div className="reading-strip-line">
              <span>No room for:</span>
              {tooLong.map(partLink)}
              {older > 0 && <Source name={older === 1 ? 'the first message here' : `the first ${older} messages here`} />}
            </div>
          )}
          {deleted && (
            <div className="reading-strip-line">
              <span>Deleted, so not read:</span>
              <Source name={deleted} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** One thing the companion reads. Without somewhere to go it is only a name. */
function Source({ to, name }: { to?: string; name: string }) {
  if (!to) return <span className="reading-strip-name" title={name}>{name}</span>
  return <Link to={to} title={name} className="reading-strip-name reading-strip-link nopy-focus">{name}</Link>
}
