import { Link, useNavigate } from 'react-router-dom'
import { format, isValid } from 'date-fns'
import { ChevronDown } from 'lucide-react'
import { MoodDot } from '../ui/MoodDot'
import { EntryInsightPanel } from './EntryInsightPanel'
import { TagLine } from './TagLine'
import { rowTitle } from './rowTitle'
import type { OptionalColumns } from './useOptionalColumns'
import { hasFileSystem } from '../../services/fs'
import { entryTitle } from '../../utils/entryTitle'
import type { JournalEntry } from '../../types/journal'

const twoLines: React.CSSProperties = {
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
}

/** The person has just marked some text in this row, so the click that ends it is not a wish to open the entry. */
function isSelectingIn(row: Element | null): boolean {
  const selection = window.getSelection()
  return !!row && !!selection && !selection.isCollapsed &&
    (row.contains(selection.anchorNode) || row.contains(selection.focusNode))
}

interface EntryRowProps {
  entry: JournalEntry
  columns: OptionalColumns
  /** All the columns there are now, for the detail that spans them. */
  columnCount: number
  /** Nothing the AI wrote may show, so there is no detail to open. */
  privateMode: boolean
  expanded: boolean
  onToggle: () => void
  /** Tint the row: the reader just came back from this entry. */
  highlighted: boolean
}

/** One entry in the list, and its detail when it is open. */
export function EntryRow({ entry, columns, columnCount, privateMode, expanded, onToggle, highlighted }: EntryRowProps) {
  const navigate = useNavigate()
  const path = `/journal/${entry.id}`
  const open = expanded && !privateMode
  const date = new Date(entry.createdAt)
  const titled = entry.title.trim() !== ''
  const name = rowTitle(entry)

  const cell: React.CSSProperties = { borderBottom: open ? 'none' : '1px solid rgba(212, 201, 184, 0.35)' }

  // The link and the button inside the row answer for themselves.
  const handleRowClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as Element).closest('a, button') || isSelectingIn(e.currentTarget)) return
    navigate(path)
  }

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // `detail` is 0 when the link is opened from the keyboard.
    if (e.detail > 0 && isSelectingIn(e.currentTarget.closest('tr'))) {
      e.preventDefault()
      return
    }
    // The desktop app has one window and no tabs, so a click with Command or
    // Shift held opens the entry here instead of loading the whole app again.
    if (hasFileSystem() && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      e.preventDefault()
      navigate(path)
    }
  }

  return (
    <>
      <tr
        data-entry-id={entry.id}
        onClick={handleRowClick}
        className={`cursor-pointer transition-colors hover:bg-[var(--warm-cream)]${highlighted ? ' entry-card--returned' : ''}`}
      >
        <td className="px-3 py-2.5 align-top" style={{ ...cell, color: 'var(--sage-text)', fontWeight: 500, whiteSpace: 'nowrap' }}>
          {isValid(date) && <time dateTime={entry.createdAt} title={format(date, 'EEEE d MMMM yyyy')}>{format(date, 'd MMM')}</time>}
        </td>
        <td className="px-3 py-2.5 align-top" style={cell}>
          <Link
            to={path}
            draggable={false}
            onClick={handleLinkClick}
            className="nopy-focus no-underline hover:underline"
            title={titled ? name : undefined}
            style={{
              ...twoLines, color: titled ? 'var(--ink)' : 'var(--manuscript)', fontWeight: titled ? 500 : 400,
              textUnderlineOffset: 3, borderRadius: 'var(--radius-sm)',
            }}
          >
            {name}
          </Link>
        </td>
        <td className="px-3 py-2.5 align-top" style={cell}>
          {entry.mood && (
            <span className="flex items-center gap-1">
              <MoodDot mood={entry.mood} />
              <span>{entry.mood.value}</span>
            </span>
          )}
        </td>
        {columns.tags && (
          <td className="px-3 py-2.5 align-top" style={cell}><TagLine tags={entry.tags} /></td>
        )}
        {columns.summary && (
          <td className="px-3 py-2.5 align-top" style={cell}>
            <div style={{ ...twoLines, color: 'var(--manuscript)', opacity: 0.75 }}>{entry.summary || '\u2014'}</div>
          </td>
        )}
        {!privateMode && (
          <td className="px-3 py-2.5 align-top" style={cell}>
            <button
              type="button"
              className="nopy-focus"
              aria-label={`${open ? 'Hide' : 'Show'} details for ${entryTitle(entry)}`}
              aria-expanded={open}
              onClick={onToggle}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--sage)', display: 'flex', alignItems: 'center', borderRadius: 'var(--radius-sm)' }}
            >
              <ChevronDown
                size={20}
                style={{ transition: 'transform var(--transition-fast)', transform: open ? 'rotate(180deg)' : 'none' }}
              />
            </button>
          </td>
        )}
      </tr>
      {open && (
        <tr>
          <td colSpan={columnCount} style={{ padding: 0, borderBottom: '1px solid rgba(212, 201, 184, 0.35)' }}>
            <EntryInsightPanel entry={entry} />
          </td>
        </tr>
      )}
    </>
  )
}
