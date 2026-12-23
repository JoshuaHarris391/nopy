import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, act, cleanup, waitFor, within } from '@testing-library/react'

/** In-memory stand-in for idb-keyval: jsdom has no IndexedDB. */
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => {}),
  del: vi.fn(async () => {}),
}))

import App from '../../App'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalStore } from '../../stores/journalStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry } from '../fixtures/insight'

function openAt(path: string) {
  window.history.replaceState(null, '', path)
  render(<App />)
}

const sidebar = () => screen.getByRole('complementary')
const go = (name: string) => fireEvent.click(within(sidebar()).getByRole('link', { name }))
const pageTitle = (name: string) => screen.findByRole('heading', { level: 2, name })
const running = () => within(sidebar()).queryAllByTestId('running-work').map((row) => row.textContent)

/** Starts an update that has reached entry 12 of 50 and goes on until it is stopped. */
function startUpdate() {
  act(() => {
    void useIndexingStore.getState().run((onProgress, signal) => new Promise((resolve) => {
      onProgress(12, 50, 'September rain', { indexed: 11, failed: 0 })
      signal.addEventListener('abort', () => resolve({ attempted: 50, indexed: 11, failed: [] }))
    }), 'needed')
  })
}

beforeEach(() => {
  useSettingsStore.setState({ privateMode: false, journalPath: '', provider: 'anthropic', apiKey: 'test', sidebarCollapsed: false })
  useNavigationStore.setState({ entries: [], index: -1 })
  useNotificationStore.getState().clear()
  useProfileStore.setState({ profile: null, loaded: true, generating: false, ending: false, phase: '' })
  useJournalStore.setState({
    entries: [makeEntry({ id: 'rain', title: 'September rain', createdAt: new Date(2026, 8, 1, 10).toISOString() })],
    loaded: true, lastError: null,
  })
})
afterEach(() => {
  act(() => {
    useIndexingStore.getState().abort()
    useIndexingStore.getState().stopEntry()
  })
  cleanup()
  useNotificationStore.getState().clear()
  window.history.replaceState(null, '', '/')
})

describe('The pages in the sidebar', () => {
  it('counts What nopy reads as part of the companion', async () => {
    /**
     * What nopy reads is reached from the companion's page and has no line of
     * its own in the sidebar. The sidebar still has to say where the reader is.
     *
     * Input: open /context.
     * Expected: Companion is the one item marked as the current page.
     */
    openAt('/context')
    await pageTitle('What nopy reads')
    const current = within(sidebar()).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current.map((a) => a.textContent)).toEqual(['Companion'])
  })

  it('leads to What nopy reads when no conversation is open, with a provider and without', async () => {
    /**
     * The line under the message box leads to What nopy reads. Without a
     * provider there is no box and no line, so the page itself has to offer
     * the way. Two ways at once would be one too many.
     *
     * Input: the companion's page without conversations; first with no
     * provider set up, then with one. Open the line and follow the link in it.
     * Expected: the link is on the page the first time only, and the line
     * opens the same page the second time.
     */
    useSettingsStore.setState({ apiKey: '' })
    openAt('/chat')
    expect(await screen.findByRole('link', { name: 'What nopy reads' })).toBeInTheDocument()

    act(() => useSettingsStore.setState({ apiKey: 'test' }))
    const line = within(await screen.findByRole('group', { name: 'What the companion reads' }))
    fireEvent.click(await line.findByRole('button'))
    expect(screen.queryByRole('link', { name: 'What nopy reads' })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Change what nopy reads' }))
    await pageTitle('What nopy reads')
  })
})

describe('Work that goes on while the writer is elsewhere', () => {
  it('is shown in the sidebar on every page but its own, and can be stopped there', async () => {
    /**
     * Updating insights takes minutes, so people start it and go back to
     * writing. The sidebar then says how far it is and offers Stop. On the
     * Insights page the page itself does both, and saying it twice would only
     * be noise.
     *
     * Input: start an update on Insights; go to the journal; go back; go to
     * the journal again and press Stop in the sidebar.
     * Expected: nothing in the sidebar on Insights, "12 of 50" on the journal,
     * nothing on Insights again. After Stop the update has ended, and focus is
     * still in the sidebar for people who use the keyboard.
     */
    openAt('/insights')
    await pageTitle('Insights')
    startUpdate()
    expect(running()).toEqual([])

    go('Journal')
    await screen.findByRole('button', { name: 'Search' })
    expect(running()).toEqual([expect.stringContaining('Updating insights, 12 of 50')])

    go('Insights')
    await pageTitle('Insights')
    expect(running()).toEqual([])
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()

    go('Journal')
    await screen.findByRole('button', { name: 'Search' })
    fireEvent.click(screen.getByRole('button', { name: 'Stop updating insights' }))
    await waitFor(() => expect(running()).toEqual([]))
    expect(useIndexingStore.getState().state).toBe('idle')
    expect(sidebar()).toHaveFocus()
  })

  it('is a ring with the same words when the sidebar is folded', async () => {
    /**
     * The folded sidebar has room for icons only. A tooltip and a name for
     * screen readers carry the words, and pressing the ring opens the page
     * that shows the work.
     *
     * Input: a folded sidebar on the journal; an update and a profile running;
     * press the ring of the update.
     * Expected: two rings with their words; then the Insights page, with the
     * ring of the profile still there.
     */
    useSettingsStore.setState({ sidebarCollapsed: true })
    openAt('/journal/list')
    await pageTitle('All entries')
    startUpdate()
    act(() => useProfileStore.setState({ generating: true, phase: 'Finding what recurs' }))

    const ring = screen.getByRole('link', { name: 'Updating insights, 12 of 50' })
    expect(ring).toHaveAttribute('title', 'Updating insights, 12 of 50')
    expect(screen.getByRole('link', { name: 'Writing your profile. Finding what recurs' })).toBeInTheDocument()

    fireEvent.click(ring)
    await pageTitle('Insights')
    expect(screen.queryByRole('link', { name: 'Updating insights, 12 of 50' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Writing your profile/ })).toBeInTheDocument()
  })

  it('says why one entry failed when its page is no longer open', async () => {
    /**
     * An entry can be updated on its own, and its page reports on that. If the
     * writer has gone elsewhere when it fails, nobody would tell them.
     *
     * Input: on the list of entries, an entry's update runs and then fails.
     * Expected: the sidebar shows it running; then an error that names the
     * entry and gives the reason.
     */
    openAt('/journal/list')
    await pageTitle('All entries')
    let fail: (reason: Error) => void = () => {}
    act(() => { void useIndexingStore.getState().runEntry('rain', () => new Promise((_, reject) => { fail = reject })) })
    expect(running()).toEqual([expect.stringContaining('Updating insights for "September rain"')])

    await act(async () => fail(new Error('The key was refused.')))
    expect(running()).toEqual([])
    const alert = within(sidebar()).getByRole('alert')
    expect(alert).toHaveTextContent('Insights for "September rain" could not be updated')
    expect(alert).toHaveTextContent('The key was refused.')
  })
})

describe('Notices when the sidebar folds', () => {
  it('move without being announced again', async () => {
    /**
     * An error shows in the sidebar while it is open, and at the top right of
     * the page when it is folded. Screen readers announce whatever is added to
     * a live region, so taking the notice out and putting it back would read
     * the error aloud a second time. It has to be the same element all along.
     *
     * Input: the sidebar open; an error arrives; fold the sidebar; unfold it.
     * Expected: the error is there once each time, in the same alert and the
     * same element. The room that the page leaves for notices is only there
     * while the sidebar is folded.
     */
    openAt('/journal/list')
    await pageTitle('All entries')
    const alert = screen.getByRole('alert')
    act(() => { useNotificationStore.getState().push({ kind: 'error', title: 'Could not reach the model', message: 'Check your connection.' }) })
    const notice = within(alert).getByTestId('notice')
    const roomOnPage = () => document.documentElement.style.getPropertyValue('--notice-space')
    expect(roomOnPage()).toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getAllByText('Could not reach the model')).toHaveLength(1)
    expect(within(screen.getByRole('alert')).getByTestId('notice')).toBe(notice)
    expect(roomOnPage()).not.toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(within(screen.getByRole('alert')).getByTestId('notice')).toBe(notice)
    expect(roomOnPage()).toBe('')
  })
})
