import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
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

import { MaintenanceSection } from '../../components/settings/sections/MaintenanceSection'
import { SettingsView } from '../../components/settings/SettingsView'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useIndexingStore } from '../../stores/indexingStore'
import type { IndexRunSummary, IndexProgress } from '../../services/entryProcessor'
import { makeEntry } from '../fixtures/insight'

const show = () => render(<MemoryRouter><MaintenanceSection /></MemoryRouter>)
const rebuildButton = () => screen.getByRole('button', { name: 'Rebuild all insights' })
const question = () => screen.queryByRole('dialog', { name: 'Rebuild all insights?' })

/** Stands in for the code that sends entries to the provider. The run goes on until `finish` or a stop. */
let finish: (summary: IndexRunSummary) => void
const processEntries = vi.fn((_config: unknown, _mode: string, onProgress: IndexProgress, signal?: AbortSignal) =>
  new Promise<IndexRunSummary>((resolve) => {
    onProgress(1, 3, 'Fresh page')
    finish = resolve
    signal?.addEventListener('abort', () => resolve({ attempted: 3, indexed: 0, failed: [] }))
  }))

beforeEach(() => {
  idbStore.clear()
  processEntries.mockClear()
  useSettingsStore.setState({ apiKey: 'test', provider: 'anthropic', localBaseUrl: 'http://localhost:1234/v1', privateMode: false })
  useIndexingStore.setState({ state: 'idle', job: null, result: null, error: null })
  useJournalStore.setState({
    entries: [makeEntry({ id: 'a' }), makeEntry({ id: 'b' }), makeEntry({ id: 'c' })],
    loaded: true,
    processEntries,
  })
})
afterEach(async () => {
  await act(async () => useIndexingStore.getState().abort())
  cleanup()
})

describe('Settings: rebuild all insights', () => {
  it('asks first, with the number of entries and who gets them, and Cancel sends nothing', async () => {
    /**
     * A rebuild sends the whole journal to the AI provider again, and a paid
     * provider charges for every entry. One stray click must not start that,
     * and the writer needs the numbers to decide.
     *
     * Input: three entries and Anthropic set up. Press the button, then
     * Cancel. Press it again and agree.
     * Expected: the question names three entries, Anthropic and the charge.
     * After Cancel nothing was sent. After agreeing, one run over everything.
     */
    show()
    fireEvent.click(rebuildButton())
    expect(question()).toHaveTextContent('all 3 entries')
    expect(question()).toHaveTextContent('to Anthropic')
    expect(question()).toHaveTextContent('Anthropic will charge your account for this')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(question()).toBeNull()
    expect(processEntries).not.toHaveBeenCalled()

    fireEvent.click(rebuildButton())
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Rebuild' })))
    expect(processEntries).toHaveBeenCalledTimes(1)
    expect(processEntries.mock.calls[0][1]).toBe('all')
  })

  it('shows progress and the result only on the button that was pressed', async () => {
    /**
     * The writer needs to know that the big job they started is going, how far
     * it is, and how it ended.
     *
     * Input: agree to a rebuild, look while it runs, let it finish.
     * Expected: the button is Stop and the entry being read is named. At the
     * end the result appears and the button is back.
     */
    show()
    fireEvent.click(rebuildButton())
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Rebuild' })))
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled()
    expect(screen.getByRole('status')).toHaveTextContent('Reading "Fresh page", 1 of 3.')

    await act(async () => finish({ attempted: 3, indexed: 3, failed: [] }))
    expect(screen.getByRole('status')).toHaveTextContent('3 entries indexed')
    expect(rebuildButton()).toBeEnabled()
  })

  it('offers Stop for an update that was started on another page', async () => {
    /**
     * nopy runs one update at a time. Starting a second one would stop the
     * first, so while one is going the button cannot start anything. It stops
     * the run instead, exactly as the button on Insights does.
     *
     * Input: an update started from Insights. Open Settings and press Stop.
     * Expected: Settings says it was started elsewhere. The run ends, and
     * nothing of its own was started.
     */
    void useIndexingStore.getState().run((onProgress, signal) => processEntries(null, 'needed', onProgress, signal), 'needed')
    show()
    expect(screen.getByRole('status')).toHaveTextContent('An update that was started elsewhere is running. Reading "Fresh page", 1 of 3.')

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Stop' })))
    expect(useIndexingStore.getState().state).toBe('idle')
    expect(processEntries).toHaveBeenCalledTimes(1)
    expect(rebuildButton()).toBeEnabled()
  })
})

describe('Settings: insights and profile when they cannot be used', () => {
  it('stays on the page without a provider, and says what it needs', () => {
    /**
     * This section used to vanish when no provider was set up, so a link to it
     * led nowhere and the choice about profiles could not be found.
     *
     * Input: no key.
     * Expected: the choice is there and works, the rebuild cannot be started,
     * and a link leads to the provider section.
     */
    useSettingsStore.setState({ apiKey: '', profileGenerationMode: 'incremental' })
    show()
    expect(screen.getByRole('link', { name: 'Set up the companion' })).toHaveAttribute('href', '/settings#provider')
    expect(rebuildButton()).toBeDisabled()

    const choice = screen.getByRole('combobox', { name: 'How a profile is rewritten' })
    expect(choice).toHaveDisplayValue('Revise')
    fireEvent.change(choice, { target: { value: 'full' } })
    expect(choice).toHaveDisplayValue('Start fresh')
    expect(useSettingsStore.getState().profileGenerationMode).toBe('full')
  })

  it('says it is paused in private mode, and turning that on ends a rebuild', async () => {
    /**
     * Private mode promises that nothing new is sent. A rebuild may be halfway
     * through the journal when the writer turns it on, so it has to end there.
     *
     * Input: the whole Settings page with a rebuild going. Turn private mode on.
     * Expected: the run is told to stop, and the section says it is paused and
     * has no buttons.
     */
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    useSettingsStore.setState({ provider: 'local', localModel: 'demo-model' })
    await act(async () => { render(<MemoryRouter><SettingsView /></MemoryRouter>) })
    fireEvent.click(rebuildButton())
    expect(question()).toHaveTextContent('with the model on this computer')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Rebuild' })))

    await act(async () => fireEvent.click(screen.getByRole('switch', { name: 'Private mode' })))
    expect(processEntries.mock.calls[0][3]?.aborted).toBe(true)
    const section = screen.getByRole('region', { name: 'Insights and profile' })
    expect(section).toHaveTextContent('Paused while private mode is on.')
    expect(section.querySelector('button')).toBeNull()
    vi.restoreAllMocks()
  })
})
