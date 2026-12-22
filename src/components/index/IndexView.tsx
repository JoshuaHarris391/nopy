import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Search, Sparkles, ChevronDown } from 'lucide-react'
import { MainHeader } from '../ui/MainHeader'
import { EmptyState } from '../ui/EmptyState'
import { MoodDot } from '../ui/MoodDot'
import { CancellableActionButton } from '../ui/CancellableActionButton'
import { InsightMarkers } from './InsightMarkers'
import { EntryInsightPanel } from './EntryInsightPanel'

import { useJournalStore } from '../../stores/journalStore'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalNavStore } from '../../stores/journalNavStore'
import { useJournalIndex } from '../../hooks/useJournalIndex'
import { useRememberedState, useRememberedScroll } from '../../hooks/usePageMemory'
import { monthLabel, monthOf } from '../../services/journalBooks'
import { isLlmConfigured } from '../../services/llm'
import { entryTitle } from '../../utils/entryTitle'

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

export function IndexView() {
  const navigate = useNavigate()
  const entries = useJournalStore((s) => s.entries)
  const loaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)
  const index = useJournalIndex()
  // Filters, the open row and the scroll offset are remembered per history
  // entry: opening an entry and coming Back finds the index as it was, while
  // a fresh visit from the rail starts clean.
  const [search, setSearch] = useRememberedState('search', '')
  // '' means every year / every month. Months are offered only for the chosen
  // year, and only the months that have entries.
  const [year, setYear] = useRememberedState('year', '')
  const [month, setMonth] = useRememberedState('month', '')
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const [expandedId, setExpandedId] = useRememberedState<string | null>('expandedId', null)
  const indexing = useIndexingStore()
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded)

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

  // Hide the Update button until the active provider is configured,
  // otherwise the dispatcher would throw.
  const ready = isLlmConfigured(llmConfig)

  const handleUpdateIndex = () => {
    if (!ready) return
    indexing.run((onProgress, signal) => useJournalStore.getState().processEntries(llmConfig, 'unindexed', onProgress, signal))
  }

  useEffect(() => {
    if (!loaded) loadEntries()
  }, [loaded, loadEntries])

  const selectedBook = year ? index.bookByYear.get(Number(year)) : undefined
  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const y = year ? Number(year) : null
    const m = month ? Number(month) : null
    return index.sorted.filter((e) => {
      if (y !== null) {
        const ref = monthOf(e.createdAt)
        if (ref.year !== y) return false
        if (m !== null && ref.month !== m) return false
      }
      if (!q) return true
      return (
        e.title.toLowerCase().includes(q) ||
        e.content.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)) ||
        (e.summary?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [index, search, year, month])
  const narrowed = !!search || !!year
  // With one year chosen the year is implied; otherwise every row states it.
  const dateFormat = year ? 'd MMM' : 'd MMM yyyy'

  return (
    <>
      <MainHeader title="Index">
        <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
          {narrowed ? `${filtered.length} of ${entries.length}` : entries.length} {entries.length === 1 ? 'entry' : 'entries'}
        </span>
        {ready && (
          <CancellableActionButton
            state={indexing.state}
            result={indexing.result}
            error={indexing.error}
            idleLabel="Update Index"
            icon={<Sparkles size={13} strokeWidth={1.8} />}
            onRun={handleUpdateIndex}
            onAbort={indexing.abort}
          />
        )}
      </MainHeader>
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto" style={{ padding: '36px 44px' }}>
        <div>
          {loaded && entries.length === 0 ? (
            <EmptyState
              title="No entries yet"
              description="Your journal index will appear here as you write entries."
            />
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
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search entries by title, theme, or keyword..."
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

              {/* Table */}
              <table className="w-full table-auto" style={{ borderCollapse: 'separate', borderSpacing: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)' }}>
                <thead>
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Date</th>
                    <th className="text-left px-3 py-2 font-semibold" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Title</th>
                    <th className="text-left px-3 py-2 font-semibold" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Mood</th>
                    <th className="hidden sm:table-cell text-left px-3 py-2 font-semibold" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Markers</th>
                    <th className="hidden sm:table-cell text-left px-3 py-2 font-semibold" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Tags</th>
                    <th className="hidden lg:table-cell text-left px-3 py-2 font-semibold w-full" style={{ fontSize: 'var(--text-label)', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--sage-text)', borderBottom: '2px solid var(--stone)' }}>Summary</th>
                    <th style={{ borderBottom: '2px solid var(--stone)', width: 40 }} />
                  </tr>
                </thead>
                {filtered.map((entry) => {
                  const isExpanded = expandedId === entry.id
                  return (
                    <tbody key={entry.id}>
                      <tr
                        data-entry-id={entry.id}
                        onClick={() => navigate(`/journal/${entry.id}`)}
                        className={`cursor-pointer transition-colors hover:bg-[var(--warm-cream)]${highlightId === entry.id ? ' entry-card--returned' : ''}`}
                      >
                        <td className="px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)', color: 'var(--sage-text)', fontWeight: 500 }}>
                          {format(new Date(entry.createdAt), dateFormat)}
                        </td>
                        <td className="px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)', fontWeight: 500, color: 'var(--ink)', minWidth: 300 }}>
                          {entryTitle(entry)}
                        </td>
                        <td className="px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)' }}>
                          {entry.mood && (
                            <span className="flex items-center gap-1">
                              <MoodDot mood={entry.mood} />
                              <span>{entry.mood.value}</span>
                            </span>
                          )}
                        </td>
                        <td className="hidden sm:table-cell px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)' }}>
                          <InsightMarkers entry={entry} />
                        </td>
                        <td className="hidden sm:table-cell px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)' }}>
                          <div className="flex flex-wrap gap-1">
                            {entry.tags.map((tag) => (
                              <span
                                key={tag}
                                style={{
                                  fontSize: 'var(--text-meta)', padding: '1px 6px', background: 'var(--warm-cream)',
                                  border: '1px solid rgba(212, 201, 184, 0.5)', borderRadius: 10,
                                  color: 'var(--bark-text)', whiteSpace: 'nowrap',
                                }}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="hidden lg:table-cell px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)', color: 'var(--manuscript)', opacity: 0.75, fontSize: 'var(--text-ui)', lineHeight: 1.5 }}>
                          {entry.summary || '\u2014'}
                        </td>
                        <td className="px-3 py-2.5 align-top" style={{ borderBottom: isExpanded ? 'none' : '1px solid rgba(212, 201, 184, 0.35)' }}>
                          <button
                            aria-label={isExpanded ? 'Collapse index details' : 'Expand index details'}
                            aria-expanded={isExpanded}
                            onClick={(e) => { e.stopPropagation(); setExpandedId(isExpanded ? null : entry.id) }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--sage)', display: 'flex', alignItems: 'center' }}
                          >
                            <ChevronDown
                              size={20}
                              style={{ transition: 'transform 200ms ease-out', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                            />
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} style={{ padding: 0, borderBottom: '1px solid rgba(212, 201, 184, 0.35)' }}>
                            <EntryInsightPanel entry={entry} />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  )
                })}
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
      </div>
    </>
  )
}
