import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Ellipsis, FolderOpen, Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Popover } from '../ui/Popover'
import { useIndexingStore } from '../../stores/indexingStore'
import { hasFileSystem } from '../../services/fs'
import { isInsightOutdated, needsInsight } from '../../services/entryRecords'
import { isMac } from '../../utils/platform'
import type { JournalEntry } from '../../types/journal'

interface EntryMenuProps {
  /** The entry as it is saved, or null on a page nothing has been written on. */
  entry: JournalEntry | null
  content: string
  /** Whether an AI provider is set up. */
  aiReady: boolean
  /** Hides everything about insights. */
  privateMode: boolean
  onOpenChange: (open: boolean) => void
  onUpdateInsights: () => void
  onReveal: () => void
  onDelete: () => void
}

const quiet: CSSProperties = { fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)', lineHeight: 1.5 }
const section: CSSProperties = { padding: '12px 16px', borderTop: '1px solid var(--stone)' }

/** "Entry details": what there is to know and do about an entry, out of the way of writing it. */
export function EntryMenu({ entry, content, aiReady, privateMode, onOpenChange, onUpdateInsights, onReveal, onDelete }: EntryMenuProps) {
  return (
    <Popover
      label="Entry details"
      align="end"
      onOpenChange={onOpenChange}
      style={{ width: 288 }}
      trigger={(button) => (
        <button
          {...button}
          type="button"
          aria-label="Entry details"
          title="Entry details"
          className="nopy-focus flex items-center justify-center cursor-pointer"
          style={{
            width: 32, height: 32, padding: 0, borderRadius: 'var(--radius-sm)',
            background: 'transparent', border: '1px solid var(--stone)', color: 'var(--sage)',
            transition: 'all var(--transition-fast)',
          }}
        >
          <Ellipsis size={16} strokeWidth={1.8} />
        </button>
      )}
    >
      {(close) => (
        <>
          <Length content={content} />
          {!privateMode && <Insights entry={entry} hasText={content.trim() !== ''} aiReady={aiReady} onUpdate={onUpdateInsights} />}
          {entry && (
            <div style={{ borderTop: '1px solid var(--stone)', padding: '6px 0' }}>
              {hasFileSystem() && (
                <MenuItem
                  onClick={() => { close(); onReveal() }}
                  disabled={!entry.sourceFilename}
                  title={entry.sourceFilename ? undefined : 'This entry has no file yet'}
                >
                  <FolderOpen size={15} strokeWidth={1.8} />
                  {isMac() ? 'Show in Finder' : 'Show in folder'}
                </MenuItem>
              )}
              <MenuItem onClick={() => { close(); onDelete() }} color="var(--coral-text)">
                <Trash2 size={15} strokeWidth={1.8} />
                Delete entry
              </MenuItem>
            </div>
          )}
        </>
      )}
    </Popover>
  )
}

/** Counted here so that it only happens while the menu is open, not on every key. */
function Length({ content }: { content: string }) {
  const words = content.split(/\s+/).filter(Boolean).length
  return (
    <p style={{ ...quiet, padding: '12px 16px' }}>
      <span>{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</span>
      {words > 0 && <span> · {Math.ceil(words / 200)} min read</span>}
    </p>
  )
}

function insightStatus(entry: JournalEntry | null): string {
  if (entry && isInsightOutdated(entry)) return 'Changed since insights were updated'
  if (!entry?.indexed || needsInsight(entry)) return 'Not included in insights yet'
  return 'Included in insights'
}

function Insights({ entry, hasText, aiReady, onUpdate }: { entry: JournalEntry | null; hasText: boolean; aiReady: boolean; onUpdate: () => void }) {
  const run = useIndexingStore((s) => s.entryRun)
  const stop = useIndexingStore((s) => s.stopEntry)
  const updatingAll = useIndexingStore((s) => s.state === 'running')
  const mine = run && run.id === entry?.id ? run : null

  if (mine && !mine.error) {
    return (
      <div className="flex items-center justify-between" style={section}>
        <span className="flex items-center gap-2" style={quiet}>
          <Loader2 size={14} strokeWidth={2} className="animate-spin" />
          Updating insights
        </span>
        <Button variant="secondary" className="nopy-focus" onClick={stop}>Stop</Button>
      </div>
    )
  }

  const busyElsewhere = updatingAll || (run !== null && !run.error)
  const canUpdate = hasText && entry !== null && !busyElsewhere
  return (
    <div className="flex flex-col gap-2" style={section}>
      <p style={quiet}>{insightStatus(entry)}</p>
      {mine?.error && (
        <p role="alert" style={{ ...quiet, color: 'var(--coral-text)', overflowWrap: 'break-word' }}>
          Insights were not updated. {mine.error}
        </p>
      )}
      {aiReady ? (
        <>
          <Button
            variant="secondary"
            className="nopy-focus"
            onClick={onUpdate}
            disabled={!canUpdate}
            title={hasText ? undefined : 'Write something first'}
            style={{ justifyContent: 'center', ...(!canUpdate && { opacity: 0.5, cursor: 'default' }) }}
          >
            <RefreshCw size={13} strokeWidth={1.8} />
            Update insights for this entry
          </Button>
          {busyElsewhere && <p style={quiet}>Available when the current update finishes.</p>}
        </>
      ) : (
        <p style={quiet}>
          No AI provider is set up.{' '}
          <Link to="/settings#provider" className="nopy-focus" style={{ color: 'var(--forest-text)', textDecoration: 'underline' }}>
            Set one up in Settings
          </Link>
        </p>
      )}
    </div>
  )
}

function MenuItem({ color = 'var(--ink)', ...props }: { color?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="nopy-focus flex items-center w-full"
      style={{
        gap: 10, padding: '7px 16px', background: 'transparent', border: 'none', color,
        fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', textAlign: 'left', outlineOffset: -2,
        cursor: props.disabled ? 'default' : 'pointer', opacity: props.disabled ? 0.5 : 1,
        transition: 'background var(--transition-fast)',
      }}
      onMouseEnter={(e) => { if (!props.disabled) e.currentTarget.style.background = 'var(--warm-cream)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
      {...props}
    />
  )
}
