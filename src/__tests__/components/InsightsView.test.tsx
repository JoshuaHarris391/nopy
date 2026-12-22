import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup, act, waitFor, within } from '@testing-library/react'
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

/** Only the provider is faked. `answer` is what the model replies to each request. */
const { answer } = vi.hoisted(() => ({ answer: vi.fn() }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: answer }
  },
}))

import { InsightsView } from '../../components/insights/InsightsView'
import { useJournalStore } from '../../stores/journalStore'
import { useIndexingStore } from '../../stores/indexingStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { textFingerprint } from '../../services/entryRecords'
import { usePageMemoryStore } from '../../stores/pageMemoryStore'
import { makeEntry, makeInsight } from '../fixtures/insight'

/** Dates inside the current year so the Year range always contains them. */
const year = new Date().getFullYear()
const at = (month: number, day: number) => new Date(year, month - 1, day, 10).toISOString()

/** A valid answer about one entry. */
const record = {
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: JSON.stringify({
    mood: { value: 6, label: 'neutral' }, inferredMood: 6, domains: ['health'],
    summary: 'A quiet day that went as it went.', safety: { flag: 'none', evidence: null },
  }) }],
}

beforeEach(() => {
  useSettingsStore.setState({ provider: 'anthropic', apiKey: 'test', privateMode: false, journalPath: '' })
  useIndexingStore.setState({ state: 'idle', progress: { current: 0, total: 0, title: '', indexed: 0, failed: 0 }, failures: {}, error: null, result: null })
})

describe('Insights page', () => {
  beforeEach(() => {
    idbStore.clear()
    // The range is remembered per location; MemoryRouter reuses one key, so
    // each test starts from a blank memory.
    usePageMemoryStore.getState().clear()
  })
  afterEach(() => {
    cleanup()
  })

  it('shows window metrics and every chart from the structured index, and re-buckets when the range changes', () => {
    /**
     * Insights is computed locally from index records. With the Year range
     * selected the metric cards summarise the year, the mood chart plots
     * every entry, the states chart has one series per state with legend
     * toggles, and the emotions heatmap has twelve monthly columns.
     * Input: four v2 entries in Jan–Mar of this year, writer moods 4, 6, 8
     * and an indexer-set 2; switch to Year; hide the anxiety series.
     * Expected: average mood 6.0 over 3 writer-rated entries; four mood
     * points; an anxiety series that disappears after its legend toggle; a
     * heatmap with 12 columns per row.
     */
    useJournalStore.setState({
      entries: [
        makeEntry({ id: 'a', createdAt: at(1, 10), mood: { value: 4, label: 'low' } }),
        makeEntry({ id: 'b', createdAt: at(2, 5), mood: { value: 6, label: 'neutral' } }),
        makeEntry({ id: 'c', createdAt: at(3, 2), mood: { value: 8, label: 'good' } }),
        makeEntry({ id: 'd', createdAt: at(3, 9), mood: { value: 2, label: 'low' }, moodSource: 'indexer' }),
      ],
      loaded: true,
      lastError: null,
    })
    render(<MemoryRouter><InsightsView /></MemoryRouter>)

    fireEvent.click(screen.getByRole('tab', { name: 'Year' }))

    expect(screen.getByTestId('metric-mood')).toHaveTextContent('6.0')
    expect(screen.getByTestId('metric-mood')).toHaveTextContent('3 writer-rated entries')
    expect(screen.getByTestId('chart-mood').querySelectorAll('[data-point]')).toHaveLength(4)

    const states = screen.getByTestId('chart-states')
    expect(states.querySelector('[data-series="anxiety"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Anxiety/ }))
    expect(states.querySelector('[data-series="anxiety"]')).toBeNull()
    expect(states.querySelector('[data-series="calm"]')).toBeNull() // calm has no confident values in the fixture

    const heat = screen.getByTestId('chart-emotions')
    const anxiousRow = heat.querySelector('[data-series="anxious"]')!
    expect(anxiousRow.querySelectorAll('[data-cell]')).toHaveLength(12)
    expect(screen.queryByTestId('insights-coverage')).toBeNull()
  })

  it('says how many entries are missing from the period, and where the rest of the number on the button is', () => {
    /**
     * The charts only know entries that were read. "Update insights" reads the
     * whole journal, while the page shows one period, so two different numbers
     * are on screen. Unless the line explains both, a writer thinks one of
     * them is wrong. Never read, read by an older nopy, and rewritten since
     * all count, because an update reads all three.
     * Input: this year, one entry of each kind and one that is up to date; two
     * years ago, one that was never read. The year is on show.
     * Expected: the button says 4, the line says 3 in this period and 1 in
     * others, and nothing on the page mentions a streak.
     */
    useJournalStore.setState({
      entries: [
        makeEntry({ id: 'new', createdAt: at(2, 1), indexed: false, insight: null, indexVersion: 0 }),
        makeEntry({ id: 'legacy', createdAt: at(2, 8), insight: null, indexVersion: 1 }),
        makeEntry({ id: 'rewritten', createdAt: at(2, 9), indexedHash: 'of the text before' }),
        makeEntry({ id: 'current', createdAt: at(2, 10) }),
        makeEntry({ id: 'old', createdAt: `${year - 2}-05-05T10:00:00.000Z`, indexed: false, insight: null, indexVersion: 0 }),
      ],
      loaded: true,
      lastError: null,
    })
    render(<MemoryRouter><InsightsView /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Year' }))

    expect(screen.getByRole('button', { name: 'Update insights (4)' })).toBeEnabled()
    expect(screen.getByTestId('insights-coverage')).toHaveTextContent("3 entries in this period aren't included yet, and 1 in other periods.")
    expect(screen.queryByText(/streak/i)).toBeNull()
  })

  it('without a provider, says what is needed and still charts the writer\'s own ratings', () => {
    /**
     * Reading entries needs an AI provider, but a writer's own mood ratings do
     * not. A button that can only fail would be a dead end, so the page points
     * to the setting instead and keeps what it can show.
     * Input: no API key; two entries with a rating, never read.
     * Expected: no Update button, a link to the provider setting, and both
     * ratings in the mood chart.
     */
    useSettingsStore.setState({ apiKey: '' })
    useJournalStore.setState({
      entries: [1, 2].map((day) => makeEntry({ id: `new-${day}`, createdAt: at(2, day), indexed: false, insight: null, indexVersion: 0 })),
      loaded: true, lastError: null,
    })
    render(<MemoryRouter><InsightsView /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Year' }))

    expect(screen.queryByRole('button', { name: /Update insights|Up to date/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Set up the companion' })).toHaveAttribute('href', '/settings#provider')
    expect(screen.getByTestId('chart-mood').querySelectorAll('[data-point]')).toHaveLength(2)
  })

  it('lists safety flags for the period with a link to the entry', () => {
    /**
     * Safety flags are never averaged away, so any flagged entry in the
     * window is listed with its date, flag and evidence.
     * Input: one entry flagged "concern" this year.
     * Expected: a safety table row with the flag, the evidence and a link
     * to /journal/<id>.
     */
    useJournalStore.setState({
      entries: [makeEntry({ id: 's1', title: 'Hard night', createdAt: at(4, 3), insight: makeInsight({ safety: { flag: 'concern', evidence: 'I cannot keep going' } }) })],
      loaded: true,
      lastError: null,
    })
    render(<MemoryRouter><InsightsView /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Year' }))

    const table = screen.getByTestId('safety-table')
    expect(table).toHaveTextContent('concern')
    expect(table).toHaveTextContent('I cannot keep going')
    expect(screen.getByRole('link', { name: 'Hard night' })).toHaveAttribute('href', '/journal/s1')
  })
})

describe('Updating insights from the Insights page', () => {
  /** An entry read before, whose words are the ones that were read. */
  const read = (id: string, title: string) => {
    const entry = makeEntry({ id, title, createdAt: at(1, 5) })
    return { ...entry, indexedHash: textFingerprint(entry) }
  }
  const button = () => screen.getByRole('button', { name: /Update insights|Up to date|Stop/ })

  beforeEach(() => {
    answer.mockReset().mockResolvedValue(record)
    useJournalStore.setState({ entries: [read('a', 'River'), read('b', 'Kitchen')], loaded: true, lastError: null })
  })
  afterEach(() => cleanup())

  it('counts a rewritten entry, reads it when asked, and is then up to date', async () => {
    /**
     * The charts describe the words that were read. After a rewrite they are
     * about words that are gone, so the entry has to be offered again. Reading
     * costs money and sends text away, so it waits for the writer to ask.
     * Input: two entries that were read; rewrite one; press the button.
     * Expected: "Up to date" and nothing to press at first; then the button
     * counts one entry and still nothing is sent; after pressing, one request
     * was sent and the button says "Up to date" again.
     */
    render(<MemoryRouter><InsightsView /></MemoryRouter>)
    expect(button()).toHaveAccessibleName('Up to date')
    expect(button()).toBeDisabled()

    await act(() => useJournalStore.getState().updateEntry('a', { content: 'Stayed in bed instead.' }))
    expect(button()).toHaveAccessibleName('Update insights (1)')
    expect(answer).not.toHaveBeenCalled()

    fireEvent.click(button())
    await waitFor(() => expect(button()).toHaveAccessibleName('Up to date'))
    expect(answer).toHaveBeenCalledTimes(1)
  })

  it('shows and stops an update that was started somewhere else, and says what is left', async () => {
    /**
     * Settings can start an update too, and the writer may walk over to this
     * page while it runs. All updates are one shared run, so this page has to
     * show it and be able to end it. Afterwards the writer needs to know that
     * some entries were not reached.
     * Input: two rewritten entries; an update started outside the page, whose
     * first answer never comes; press Stop.
     * Expected: Stop is there without pointing at it, with progress in words;
     * afterwards the page says it was stopped and that 2 entries are left.
     */
    await useJournalStore.getState().updateEntry('a', { content: 'One.' })
    await useJournalStore.getState().updateEntry('b', { content: 'Two.' })
    answer.mockImplementation((_request, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('Request was aborted.')))
    }))
    void useIndexingStore.getState().run((onProgress, signal) => (
      useJournalStore.getState().processEntries(selectLlmConfig(useSettingsStore.getState()), 'all', onProgress, signal)
    ), 'all')
    render(<MemoryRouter><InsightsView /></MemoryRouter>)

    await waitFor(() => expect(screen.getByTestId('insights-coverage')).toHaveTextContent('Reading "River", 1 of 2.'))
    expect(button()).toHaveAccessibleName('Stop')
    fireEvent.click(button())

    expect(await screen.findByText('The update was stopped. 2 entries still need updating.')).toBeInTheDocument()
    expect(button()).toHaveAccessibleName('Update insights (2)')
  })

  it('names an entry that could not be read, with the reason, for as long as it is left', async () => {
    /**
     * The notice about a failed entry goes away by itself. Someone who comes
     * to the page later would see a number that will not go down and no
     * explanation, so the page keeps it until the entry has been read.
     * Input: two rewritten entries; the model refuses the first and answers
     * the second; leave the page and come back.
     * Expected: the button counts one, and the page names River and why.
     */
    await useJournalStore.getState().updateEntry('a', { content: 'One.' })
    await useJournalStore.getState().updateEntry('b', { content: 'Two.' })
    answer.mockResolvedValueOnce({ stop_reason: 'refusal', content: [] })
    render(<MemoryRouter><InsightsView /></MemoryRouter>)
    fireEvent.click(button())
    await waitFor(() => expect(button()).toHaveAccessibleName('Update insights (1)'))
    cleanup()
    render(<MemoryRouter><InsightsView /></MemoryRouter>)

    expect(within(screen.getByRole('status')).getByText(/^"River" could not be read\. .+/)).toBeInTheDocument()
  })
})
