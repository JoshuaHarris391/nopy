import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => {
    idbStore.set(key, value)
  }),
  del: vi.fn(async (key: unknown) => {
    idbStore.delete(key)
  }),
}))

import { IndexView } from '../../components/index/IndexView'
import { useJournalStore } from '../../stores/journalStore'
import { useIndexingStore } from '../../stores/indexingStore'
import { usePageMemoryStore } from '../../stores/pageMemoryStore'
import { makeEntry, makeInsight } from '../fixtures/insight'

describe('All entries: markers and detail', () => {
  beforeEach(() => {
    idbStore.clear()
    // The open row is remembered per location; MemoryRouter reuses one key.
    usePageMemoryStore.getState().clear()
    useIndexingStore.setState({ failures: {} })
    useJournalStore.setState({
      entries: [
        makeEntry({
          id: 'v2', title: 'Sunday, again',
          insight: makeInsight({ safety: { flag: 'monitor', evidence: "can't see the point of any of it" } }),
        }),
        makeEntry({
          id: 'legacy', title: 'An older day', createdAt: '2024-11-02T10:00:00.000Z',
          insight: null, indexVersion: 1, tags: ['work stress'], summary: 'A summary from the old index.',
        }),
      ],
      loaded: true,
      lastError: null,
    })
  })
  afterEach(() => {
    cleanup()
  })

  it('says in the detail that the last run could not index an entry, with the reason', () => {
    /**
     * When a run fails on an entry, the writer should be able to find that
     * entry in the list and see why, without opening the developer console.
     * The indexing store keeps the reason against the entry id until the
     * next run; the detail shows it until the entry has a usable record.
     *
     * Input: an unindexed entry, and a failure recorded against its id.
     * Expected: its detail shows a "not included" marker whose tooltip is the
     * reason; the detail of an indexed entry has its own markers instead.
     */
    useJournalStore.setState({
      entries: [
        ...useJournalStore.getState().entries,
        makeEntry({ id: 'failed', title: 'A hard one', indexed: false, insight: null, indexVersion: 0, summary: null, tags: [] }),
      ],
    })
    useIndexingStore.setState({ failures: { failed: 'The model did not return valid JSON.' } })

    render(<MemoryRouter><IndexView /></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: 'Show details for A hard one' }))
    const marker = screen.getByTestId('marker-index-failed')
    expect(marker).toHaveTextContent('not included')
    expect(marker).toHaveAttribute('title', 'The model did not return valid JSON.')

    fireEvent.click(screen.getByRole('button', { name: 'Show details for Sunday, again' }))
    expect(screen.queryByTestId('marker-index-failed')).toBeNull()
    expect(screen.getByTestId('marker-safety')).toHaveTextContent('monitor')
  })

  it('shows the markers and the full record, with raw JSON, in the detail', () => {
    /**
     * The list is where the writer sees what the instrument recorded about
     * each entry. The row stays quiet: date, title, mood, tags, summary. The
     * detail starts with the markers (a safety flag first, the strongest
     * emotion, who was there), then shows every section; and "View raw details"
     * exposes the exact JSON stored, for anyone who wants to check the instrument.
     *
     * Input: one v2-indexed entry flagged "monitor" and one legacy entry.
     * Expected: no markers in the rows. Expanding the v2 row shows a
     * "monitor" safety marker, "anxious 8", Maya and the quote; clicking
     * "View raw details" reveals JSON containing indexVersion 2 and the quote text. Expanding the legacy row shows a
     * "legacy" pill and the note about the older version instead.
     */
    render(<MemoryRouter><IndexView /></MemoryRouter>)

    expect(screen.queryByTestId('marker-safety')).toBeNull()
    expect(screen.queryByTestId('marker-legacy')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show details for Sunday, again' }))
    expect(screen.getByTestId('marker-safety')).toHaveTextContent('monitor')
    expect(screen.getByTestId('marker-emotion')).toHaveTextContent('anxious 8')
    expect(screen.getByTestId('marker-people')).toHaveTextContent('Maya')
    expect(screen.getByText(/checking someones face first/)).toBeInTheDocument()
    expect(screen.getAllByText('Maya').length).toBeGreaterThan(1) // marker plus panel
    expect(screen.getByText('Focal event')).toBeInTheDocument()
    expect(screen.queryByTestId('raw-index')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'View raw details' }))
    const raw = screen.getByTestId('raw-index')
    expect(raw).toHaveTextContent('"indexVersion": 2')
    expect(raw).toHaveTextContent('checking someones face first')
    expect(raw).toHaveTextContent('"flag": "monitor"')

    fireEvent.click(screen.getByRole('button', { name: 'Show details for An older day' }))
    expect(screen.getByTestId('marker-legacy')).toHaveTextContent('legacy')
    expect(screen.getByTestId('legacy-note')).toHaveTextContent('Read by an older version of nopy')
    expect(screen.getAllByText('A summary from the old index.').length).toBe(2) // row cell plus panel
  })
})
