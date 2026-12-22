import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, act, cleanup } from '@testing-library/react'
import { BrowserRouter, Routes, Route, Link, Outlet } from 'react-router-dom'

/** In-memory stand-in for IndexedDB, which jsdom does not have. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/**
 * The journal folder, held in memory: path to file text. `hold()` makes the
 * next writes wait, like a slow or stuck disk, until `release()` is called.
 */
const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  gate: null as Promise<void> | null,
  release: () => {},
  hold() {
    disk.gate = new Promise<void>((resolve) => { disk.release = () => { disk.gate = null; resolve() } })
  },
}))
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(async (path: string) => path === '/journal' || disk.files.has(path)),
  mkdir: vi.fn(async () => {}),
  readDir: vi.fn(async () => [...disk.files.keys()].map((path) => ({ name: path.slice('/journal/'.length) }))),
  readTextFile: vi.fn(async (path: string) => disk.files.get(path) ?? ''),
  remove: vi.fn(async (path: string) => { disk.files.delete(path) }),
  writeTextFile: vi.fn(async (path: string, text: string) => {
    if (disk.gate) await disk.gate
    disk.files.set(path, text)
  }),
}))

import { writeTextFile } from '@tauri-apps/plugin-fs'
import { EntryEditor } from '../../components/journal/EntryEditor'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { NoticeStack } from '../../app/NoticeStack'
import { entryToMarkdown } from '../../services/fs'
import type { JournalEntry } from '../../types/journal'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const NOW = new Date(2026, 11, 23, 9, 30)

function seed(id: string, title: string, day: number): JournalEntry {
  const at = new Date(2026, 11, day, 9, 0).toISOString()
  return {
    id, title, content: `${title}, as first written.`, createdAt: at, updatedAt: at,
    mood: null, tags: [], summary: null, indexed: false,
    sourceFilename: `${title.toLowerCase().replace(/\s+/g, '-')}.md`,
  }
}

/** Links like the sidebar's: they know nothing about the editor or its unsaved words. */
function Shell() {
  return (
    <>
      <nav>
        <Link to="/insights">Insights</Link>
        <Link to="/journal/new">New Entry</Link>
        <Link to={`/journal/${B}`}>Open second entry</Link>
        <Link to={`/journal/${A}`}>Open first entry</Link>
      </nav>
      <NoticeStack />
      <Outlet />
    </>
  )
}

/** The app's own routes and StrictMode, which runs every effect twice as it does in development. */
function openAppAt(path: string) {
  window.history.replaceState(null, '', path)
  return render(
    <StrictMode>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/journal/new" element={<EntryEditor />} />
            <Route path="/journal/:id" element={<EntryEditor />} />
            <Route path="/insights" element={<h1>Insights page</h1>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StrictMode>,
  )
}

const body = () => screen.getByRole('textbox', { name: 'Entry body' })
const title = () => screen.getByRole('textbox', { name: 'Entry title' })
const write = (text: string) => fireEvent.change(body(), { target: { value: text } })
const click = (name: string) => fireEvent.click(screen.getByRole('link', { name }))
const entries = () => useJournalStore.getState().entries
const entry = (id: string) => entries().find((e) => e.id === id)
const files = () => [...disk.files.keys()].map((p) => p.slice('/journal/'.length)).sort()
const file = (name: string) => disk.files.get(`/journal/${name}`) ?? ''
const saveWithKeyboard = () => act(async () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', metaKey: true }))
})

/**
 * Just enough of the desktop window for Tauri's own onCloseRequested to run
 * against: it registers a listener, and asks for the window to be destroyed
 * once that listener has finished.
 */
const desktopWindow = {
  destroyed: false,
  callbacks: [] as ((event: unknown) => void)[],
  closeListener: null as ((event: unknown) => void) | null,
  requestClose() { this.closeListener?.({ event: 'tauri://close-requested', id: 1, payload: null }) },
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  idbStore.clear()
  disk.files.clear()
  disk.gate = null
  desktopWindow.destroyed = false
  Object.assign(window, {
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
      transformCallback: (callback: (event: unknown) => void) => desktopWindow.callbacks.push(callback) - 1,
      invoke: async (command: string, args: { event?: string; handler?: number }) => {
        if (command === 'plugin:event|listen' && args.event === 'tauri://close-requested') {
          desktopWindow.closeListener = desktopWindow.callbacks[args.handler!]
        }
        if (command === 'plugin:window|destroy') desktopWindow.destroyed = true
        return 1
      },
    },
  })
  useSettingsStore.setState({ journalPath: '/journal' })
  const saved = [seed(A, 'First entry', 20), seed(B, 'Second entry', 21)]
  for (const e of saved) disk.files.set(`/journal/${e.sourceFilename}`, entryToMarkdown(e))
  useJournalStore.setState({ entries: saved, loaded: true, lastError: null })
  useNotificationStore.getState().clear()
})

afterEach(async () => {
  disk.release()
  cleanup()
  await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  vi.useRealTimers()
})

describe('Leaving an entry without pausing first', () => {
  it('keeps a new entry when the writer clicks a sidebar link straight after typing', async () => {
    /**
     * nopy saves a moment after the last keystroke. Leaving used to cancel
     * that pending save, so clicking a sidebar link mid-thought threw away
     * everything since the last pause: for a new entry, all of it.
     *
     * Input: a new page; type; click Insights at once.
     * Expected: exactly one new entry, in the app and as a file, with every
     * word; and the writer is on Insights, not pulled back to the entry.
     */
    openAppAt('/journal/new')
    write('I have not stopped to think yet')
    click('Insights')

    await screen.findByText('Insights page')
    await waitFor(() => expect(file('2026-12-23.md')).toContain('I have not stopped to think yet'))
    expect(entries().filter((e) => e.content === 'I have not stopped to think yet')).toHaveLength(1)
    expect(files()).toEqual(['2026-12-23.md', 'first-entry.md', 'second-entry.md'])
    expect(window.location.pathname).toBe('/insights')
  })

  it('keeps an edit to an old entry when the writer clicks a sidebar link straight after typing', async () => {
    /**
     * The same loss for an entry that already exists: the words added since
     * the last pause vanished and the file kept its old text.
     *
     * Input: open the first entry; change its text; click Insights at once.
     * Expected: the store and the entry's own file hold the new text.
     */
    openAppAt(`/journal/${A}`)
    write('First entry, with one more line.')
    click('Insights')

    await screen.findByText('Insights page')
    await waitFor(() => expect(file('first-entry.md')).toContain('with one more line.'))
    expect(entry(A)?.content).toBe('First entry, with one more line.')
  })

  it('saves an edit to the entry it was typed in when another entry opens in its place', async () => {
    /**
     * Going from one entry to another keeps the same editor on screen and
     * swaps the text inside it. The unsaved words must land in the entry
     * being left, never in the one being opened.
     *
     * Input: open the first entry; change it; follow a link to the second.
     * Expected: the first holds the new text; the second is untouched, on
     * screen and on disk.
     */
    openAppAt(`/journal/${A}`)
    write('Typed in the first entry')
    click('Open second entry')

    await waitFor(() => expect(title()).toHaveValue('Second entry'))
    await waitFor(() => expect(file('first-entry.md')).toContain('Typed in the first entry'))
    expect(entry(A)?.content).toBe('Typed in the first entry')
    expect(body()).toHaveValue('Second entry, as first written.')
    expect(file('second-entry.md')).toContain('Second entry, as first written.')
  })

  it('finishes a save that was already running, without pulling the writer back', async () => {
    /**
     * The first save of a new page also gives the page its own address. If
     * the writer leaves, and starts another page, while that save is still
     * being written, it must finish quietly: no jump back, no second copy,
     * and nothing from the first page showing on the second.
     *
     * Input: a slow disk; type; save; type more; click New Entry; type there;
     * then the disk catches up.
     * Expected: the blank page opened at once; two new entries, two files,
     * each with its own words.
     */
    disk.hold()
    openAppAt('/journal/new')
    write('First page')
    await saveWithKeyboard()
    write('First page, and the rest of it')
    click('New Entry')

    await waitFor(() => expect(body()).toHaveValue(''))
    expect(window.location.pathname).toBe('/journal/new')
    write('Second page')
    click('Insights')
    await screen.findByText('Insights page')
    disk.release()

    await waitFor(() => expect(files()).toEqual(['2026-12-23-2.md', '2026-12-23.md', 'first-entry.md', 'second-entry.md']))
    await waitFor(() => expect(file('2026-12-23.md')).toContain('First page, and the rest of it'))
    expect(file('2026-12-23-2.md')).toContain('Second page')
    expect(entries()).toHaveLength(4)
    expect(window.location.pathname).toBe('/insights')
  })

  it('shows the entry again when the writer goes Back to the page they left', async () => {
    /**
     * A new page left before its first save never got an address of its own,
     * so Back leads to the address for a new page. Showing a blank page
     * there would look exactly like losing the entry.
     *
     * Input: a new page; type; click Insights at once; go Back.
     * Expected: the words are on the page, and there is still only one entry
     * holding them.
     */
    openAppAt('/journal/new')
    write('Left in a hurry')
    click('Insights')
    await screen.findByText('Insights page')
    act(() => { window.history.back() })

    await waitFor(() => expect(body()).toHaveValue('Left in a hurry'))
    expect(entries().filter((e) => e.content === 'Left in a hurry')).toHaveLength(1)
  })

  it('leaves nothing behind when a new page was never written on', async () => {
    /**
     * Opening a new page and changing your mind should not leave an empty
     * entry in the journal, whichever way you leave.
     *
     * Input: open a new page; press Cmd+S; click Insights.
     * Expected: still the two entries there were, and their two files.
     */
    openAppAt('/journal/new')
    await saveWithKeyboard()
    click('Insights')

    await screen.findByText('Insights page')
    expect(entries()).toHaveLength(2)
    expect(files()).toEqual(['first-entry.md', 'second-entry.md'])
  })

  it('saves when the page is hidden', async () => {
    /**
     * Switching to another app, or the system putting nopy away, may be the
     * last thing the page hears about. It saves then rather than waiting.
     *
     * Input: type in the first entry; the page becomes hidden.
     * Expected: the file holds the new text, with no timer having run.
     */
    openAppAt(`/journal/${A}`)
    write('Typed just before switching away')
    act(() => { window.dispatchEvent(new Event('pagehide')) })

    await waitFor(() => expect(file('first-entry.md')).toContain('Typed just before switching away'))
  })
})

describe('Two entries on the same day', () => {
  it('gives each its own file without interrupting the writer, and keeps those names', async () => {
    /**
     * Files are named from the title, or from the date when there is none.
     * The second untitled entry of a day therefore wants the first one's
     * name. It used to be refused and a rename box opened over the page,
     * catching the next keystrokes. Now a number is added and nothing shows.
     * The number has to stick: saving again must not make a third file.
     *
     * Input: write and save one new page; write and save another; add to it
     * and save again.
     * Expected: 2026-12-23.md and 2026-12-23-2.md, both complete; no dialog;
     * the cursor never leaves the page.
     */
    openAppAt('/journal/new')
    write('Morning pages')
    await saveWithKeyboard()
    await waitFor(() => expect(file('2026-12-23.md')).toContain('Morning pages'))

    click('New Entry')
    await waitFor(() => expect(body()).toHaveValue(''))
    body().focus()
    write('Evening pages')
    await saveWithKeyboard()
    await waitFor(() => expect(file('2026-12-23-2.md')).toContain('Evening pages'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(body())

    write('Evening pages, continued')
    await saveWithKeyboard()
    await waitFor(() => expect(file('2026-12-23-2.md')).toContain('Evening pages, continued'))
    expect(file('2026-12-23.md')).toContain('Morning pages')
    expect(files()).toEqual(['2026-12-23-2.md', '2026-12-23.md', 'first-entry.md', 'second-entry.md'])
  })
})

describe('Words that could not be written to the folder', () => {
  it('survive a sync, and reach the file on the next save', async () => {
    /**
     * Sync takes the folder as the truth and replaces what the app holds. If
     * the last save failed (a full disk, a folder briefly out of reach), the
     * file is older than the app's copy, and trusting it would throw away
     * the newer words.
     *
     * Input: a write that fails; type in the first entry and leave; sync;
     * then save the entry once more with the disk working again.
     * Expected: the new words are still there after the sync, and then in
     * the file.
     */
    openAppAt(`/journal/${A}`)
    vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('disk full'))
    write('Typed while the disk was full')
    click('Insights')
    await screen.findByText('Insights page')

    await act(async () => { await useJournalStore.getState().syncFromDisk() })
    expect(file('first-entry.md')).toContain('First entry, as first written.')
    expect(entry(A)?.content).toBe('Typed while the disk was full')

    await act(async () => { await useJournalStore.getState().updateEntry(A, {}) })
    expect(file('first-entry.md')).toContain('Typed while the disk was full')
  })

  it('are named in one notice once the writer has left, until the entry is saved', async () => {
    /**
     * A failed save shows a red bar above the entry. A save made on the way
     * out fails after the entry has gone, so there is no bar above it to
     * see. A notice has to say it instead, or the writer believes the words
     * are in their folder when they are not. The next entry they open must
     * not carry the bar as well: it would look like that entry had failed.
     *
     * Input: a full disk; type in the first entry and go straight to the
     * second; go back, add more and leave again; then, with room on the
     * disk, go back and add once more.
     * Expected: after each failure exactly one notice, naming the first entry
     * and the reason, and no bar over the second entry. The words are still
     * in the journal. Once they reach the file the notice goes.
     */
    const notices = () => screen.queryAllByText('Couldn\'t save "First entry" to your journal folder')
    const bar = () => screen.queryByText(/^Failed to save/)
    openAppAt(`/journal/${A}`)

    vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('disk full'))
    write('Typed while the disk was full')
    click('Open second entry')
    await waitFor(() => expect(notices()).toHaveLength(1))
    expect(screen.getByText(/Reason: disk full/)).toBeInTheDocument()
    expect(title()).toHaveValue('Second entry')
    expect(bar()).toBeNull()
    expect(entry(A)?.content).toBe('Typed while the disk was full')

    click('Open first entry')
    await waitFor(() => expect(body()).toHaveValue('Typed while the disk was full'))
    vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('still full'))
    write('Typed while the disk was full, twice')
    click('Insights')
    await screen.findByText(/Reason: still full/)
    expect(notices()).toHaveLength(1)

    click('Open first entry')
    await waitFor(() => expect(body()).toHaveValue('Typed while the disk was full, twice'))
    write('Typed when there was room again')
    await saveWithKeyboard()
    await waitFor(() => expect(file('first-entry.md')).toContain('Typed when there was room again'))
    await waitFor(() => expect(notices()).toHaveLength(0))
  })

  it('are left to the bar above the entry while it is still open', async () => {
    /**
     * With the entry on screen, the bar above it already says what went
     * wrong. A notice saying the same would only be noise.
     *
     * Input: a full disk; type in the first entry; press Cmd+S and stay.
     * Expected: the bar, with the reason, and no notice.
     */
    openAppAt(`/journal/${A}`)
    vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('disk full'))
    write('Typed while the disk was full')
    await saveWithKeyboard()

    await screen.findByText('Failed to save "First entry" to disk: disk full')
    expect(useNotificationStore.getState().items).toEqual([])
  })
})

describe('Closing the window', () => {
  it('saves unsaved words before the window goes', async () => {
    /**
     * Closing the desktop window ends the app. Tauri asks first and waits
     * for the answer, which is the moment to write down what is unsaved.
     *
     * Input: type in the first entry; close the window; the disk is slow.
     * Expected: the window stays while the file is being written, and is
     * gone once it has been.
     */
    openAppAt(`/journal/${A}`)
    await waitFor(() => expect(desktopWindow.closeListener).not.toBeNull())
    write('Typed just before closing')
    disk.hold()
    desktopWindow.requestClose()
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(desktopWindow.destroyed).toBe(false)

    disk.release()
    await waitFor(() => expect(desktopWindow.destroyed).toBe(true))
    expect(file('first-entry.md')).toContain('Typed just before closing')
  })

  it('still closes when the save never finishes', async () => {
    /**
     * Once nopy listens for the close request, the window closes only when
     * the listener lets it. A stuck disk must not leave the writer with a
     * window that cannot be closed, so the wait is limited to three seconds.
     *
     * Input: a disk that never answers; type; close the window.
     * Expected: the window is gone shortly after three seconds.
     */
    openAppAt(`/journal/${A}`)
    await waitFor(() => expect(desktopWindow.closeListener).not.toBeNull())
    write('These words are on their way to a stuck disk')
    disk.hold()
    desktopWindow.requestClose()

    await waitFor(() => expect(desktopWindow.destroyed).toBe(true), { timeout: 4000 })
  })
})
