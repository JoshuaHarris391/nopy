import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom'
import { Search, ChevronDown } from 'lucide-react'
import { MainHeader } from '../ui/MainHeader'
import { EmptyState } from '../ui/EmptyState'
import { PageBody } from '../ui/PageBody'
import { EntryRow } from './EntryRow'
import { groupByYear, matchesSearch } from './listEntries'
import { wantsSearch } from './searchState'
import { useOptionalColumns } from './useOptionalColumns'

import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useJournalNavStore } from '../../stores/journalNavStore'
import { useJournalIndex } from '../../hooks/useJournalIndex'
import { useRememberedState, useRememberedScroll } from '../../hooks/usePageMemory'
import { monthLabel, monthOf } from '../../services/journalBooks'

/** How long the row of the entry just closed stays tinted on return. */
const HIGHLIGHT_MS = 1600

const filterBoxStyle: React.CSSProperties = {
  background: 'var(--warm-cream)',
  border: '1px solid var(--stone)',
  borderRadius: 'var(--radius-sm)',
  transition: 'border-color var(--transition-gentle)',
}

/** A native select dressed like the search box, with the app's chevron. */
function FilterSelect({ label, value, onChange, children }: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <div className="relative flex items-center" style={filterBoxStyle}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer"
        style={{
          appearance: 'none', border: 'none', background: 'transparent', outline: 'none',
          padding: '9px 32px 9px 14px', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--ink)',
        }}
        onFocus={(e) => (e.currentTarget.parentElement!.style.borderColor = 'var(--bark)')}
        onBlur={(e) => (e.currentTarget.parentElement!.style.borderColor = 'var(--stone)')}
      >
        {children}
      </select>
      <ChevronDown size={14} strokeWidth={2} className="absolute pointer-events-none" style={{ right: 12, color: 'var(--sage)' }} />
    </div>
  )
}

function HeaderCell({ width, children }: { width?: number | string; children: React.ReactNode }) {
  return (
    <th
      scope="col"
      className="text-left"
      style={{
        width, padding: '8px 12px', fontSize: 'var(--text-label)', fontWeight: 600, textTransform: 'uppercase',
        letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)',
      }}
    >
      {children}
    </th>
  )
}

/** "All entries": every entry in the journal, newest first, to search and narrow. */
export function IndexView() {
  const entries = useJournalStore((s) => s.entries)
  const loaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)
  const privateMode = useSettingsStore((s) => s.privateMode)
  const index = useJournalIndex()
  // Filters, the open row and the scroll offset are remembered per history
  // entry: opening an entry and coming Back finds the list as it was, while
  // a fresh visit from the rail starts clean.
  const [search, setSearch] = useRememberedState('search', '')
  // '' means every year / every month. Months are offered only for the chosen
  // year, and only the months that have entries.
  const [year, setYear] = useRememberedState('year', '')
  const [month, setMonth] = useRememberedState('month', '')
  const [expandedId, setExpandedId] = useRememberedState<string | null>('expandedId', null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded)

  // The journal's Search button opens this page to type in. Coming Back to it
  // is a return to the list, so the cursor is left alone.
  const searchRef = useRef<HTMLInputElement>(null)
  const { state } = useLocation()
  const arrivedBy = useNavigationType()
  const [startInSearch] = useState(() => wantsSearch(state) && arrivedBy !== NavigationType.Pop)
  useEffect(() => {
    if (startInSearch) searchRef.current?.focus({ preventScroll: true })
  }, [startInSearch])

  // Coming Back from an entry: tint its row so the eye lands on it. Decided
  // once at mount and consumed, so a later visit does not repeat it.
  const [highlightId, setHighlightId] = useState<string | null>(() => useJournalNavStore.getState().revealEntryId)
  useLayoutEffect(() => {
    if (highlightId) useJournalNavStore.getState().setRevealEntry(null)
  }, [highlightId])
  useEffect(() => {
    if (!highlightId || !loaded) return
    const t = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS)
    return () => clearTimeout(t)
  }, [highlightId, loaded])

  useEffect(() => {
    if (!loaded) loadEntries()
  }, [loaded, loadEntries])

  const selectedBook = year ? index.bookByYear.get(Number(year)) : undefined
  const filtered = useMemo(() => {
    const y = year ? Number(year) : null
    const m = month ? Number(month) : null
    return index.sorted.filter((e) => {
      if (y !== null) {
        const ref = monthOf(e.createdAt)
        if (ref.year !== y) return false
        if (m !== null && ref.month !== m) return false
      }
      return matchesSearch(e, search, privateMode)
    })
  }, [index, search, year, month, privateMode])
  const narrowed = !!search || !!year

  // Rows give the day and month. The year is in the Year box when one is
  // chosen; otherwise a journal of several years says which one it is in, even
  // when a search finds entries from only one of them.
  const groups = useMemo(() => groupByYear(filtered), [filtered])
  const showYears = !year && index.books.length > 1

  const tableRef = useRef<HTMLDivElement>(null)
  const room = useOptionalColumns(tableRef)
  const columns = { tags: room.tags && !privateMode, summary: room.summary && !privateMode }
  const columnCount = 3 + Number(columns.tags) + Number(columns.summary) + Number(!privateMode)

  return (
    <>
      <MainHeader width="wide" title="All entries">
        <span role="status" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
          {narrowed ? `${filtered.length} of ${entries.length}` : entries.length} {entries.length === 1 ? 'entry' : 'entries'}
        </span>
      </MainHeader>
      <PageBody width="wide" scrollRef={scrollRef} onScroll={onScroll}>
        <div ref={tableRef}>
          {loaded && entries.length === 0 ? (
            <EmptyState title="No entries yet" description="Every entry you write will be listed here." />
          ) : (
            <>
              {/* Search + period filters */}
              <div className="flex flex-wrap items-stretch gap-2.5" style={{ marginBottom: 20 }}>
                <div
                  className="flex items-center gap-2.5 flex-1"
                  style={{ ...filterBoxStyle, padding: '9px 14px', minWidth: 220 }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--bark)')}
                  onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--stone)')}
                >
                  <Search size={15} strokeWidth={2} style={{ color: 'var(--sage)', flexShrink: 0 }} />
                  <input
                    ref={searchRef}
                    type="text"
                    aria-label="Search entries"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={privateMode ? 'Search entries by title or words...' : 'Search entries by title, tag or words...'}
                    style={{
                      flex: 1, border: 'none', background: 'transparent',
                      fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--ink)', outline: 'none',
                    }}
                  />
                </div>
                <FilterSelect label="Year" value={year} onChange={(v) => { setYear(v); setMonth('') }}>
                  <option value="">All years</option>
                  {index.books.map((b) => (
                    <option key={b.year} value={String(b.year)}>{b.year}</option>
                  ))}
                </FilterSelect>
                {selectedBook && (
                  <FilterSelect label="Month" value={month} onChange={setMonth}>
                    <option value="">All months</option>
                    {selectedBook.months.map((m) => (
                      <option key={m.month} value={String(m.month)}>{monthLabel(m.month)}</option>
                    ))}
                  </FilterSelect>
                )}
              </div>

              <table className="w-full" style={{ tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', lineHeight: 1.5 }}>
                <thead>
                  <tr>
                    <HeaderCell width={76}>Date</HeaderCell>
                    <HeaderCell>Title</HeaderCell>
                    <HeaderCell width={76}>Mood</HeaderCell>
                    {columns.tags && <HeaderCell width={214}>Tags</HeaderCell>}
                    {columns.summary && <HeaderCell width="33%">Summary</HeaderCell>}
                    {!privateMode && <HeaderCell width={40}><span className="sr-only">Details</span></HeaderCell>}
                  </tr>
                </thead>
                {groups.map((group) => (
                  <tbody key={group.year}>
                    {showYears && (
                      <tr>
                        <th
                          scope="rowgroup"
                          colSpan={columnCount}
                          className="text-left"
                          style={{
                            padding: '16px 12px 6px', fontFamily: 'var(--font-title)', fontSize: 'var(--text-body)', fontWeight: 600,
                            lineHeight: 1.2, color: 'var(--ink)', borderBottom: '1px solid var(--stone)',
                          }}
                        >
                          {group.year}
                        </th>
                      </tr>
                    )}
                    {group.entries.map((entry) => (
                      <EntryRow
                        key={entry.id}
                        entry={entry}
                        columns={columns}
                        columnCount={columnCount}
                        privateMode={privateMode}
                        expanded={expandedId === entry.id}
                        onToggle={() => setExpandedId((id) => (id === entry.id ? null : entry.id))}
                        highlighted={highlightId === entry.id}
                      />
                    ))}
                  </tbody>
                ))}
              </table>

              {filtered.length === 0 && narrowed && (
                <div className="py-8 text-center" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--sage-text)' }}>
                  {search ? `No entries match "${search}"` : 'No entries'}
                  {year && ` in ${month ? `${monthLabel(Number(month))} ` : ''}${year}`}
                </div>
              )}
            </>
          )}
        </div>
      </PageBody>
    </>
  )
}
