import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/react'

/** In-memory stand-in for IndexedDB, which jsdom does not have. It outlives a restart, as the real one does. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/** The writer's disk: folders, and path to file text. `picked` is what they choose in the system's folder window. */
const disk = vi.hoisted(() => ({
  folders: new Set<string>(),
  files: new Map<string, string>(),
  picked: null as string | null,
}))
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(async (path: string) => disk.folders.has(path) || disk.files.has(path)),
  mkdir: vi.fn(async (path: string) => { disk.folders.add(path) }),
  readDir: vi.fn(async (path: string) => [...disk.files.keys()]
    .filter((file) => file.startsWith(`${path}/`) && !file.slice(path.length + 1).includes('/'))
    .map((file) => ({ name: file.slice(path.length + 1) }))),
  readTextFile: vi.fn(async (path: string) => disk.files.get(path) ?? ''),
  remove: vi.fn(async (path: string) => { disk.files.delete(path) }),
  writeTextFile: vi.fn(async (path: string, text: string) => { disk.files.set(path, text) }),
}))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(async () => disk.picked) }))

import { exists, readDir } from '@tauri-apps/plugin-fs'
import App from '../../App'
import { entryToMarkdown } from '../../services/fs'
import { useJournalStore } from '../../stores/journalStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry } from '../fixtures/insight'

const A = '/Users/demo/everyday'
const B = '/Users/demo/travel'

function putJournal(folder: string, title: string) {
  disk.folders.add(folder)
  disk.files.set(`${folder}/entry.md`, entryToMarkdown(makeEntry({ id: `in ${folder}`, title, createdAt: new Date(2026, 11, 20, 9).toISOString() })))
}

/**
 * Opens nopy as a fresh start does: settings and the cache are read back, and
 * nothing else is remembered. StrictMode runs every effect twice, as it does
 * in development.
 */
async function startNopy() {
  cleanup()
  window.history.replaceState(null, '', '/')
  await useSettingsStore.persist.rehydrate()
  useJournalStore.setState({ entries: [], loaded: false, lastError: null })
  useNavigationStore.setState({ entries: [], index: -1 })
  render(<StrictMode><App /></StrictMode>)
}

const recents = () => useSettingsStore.getState().recentJournals.map((j) => j.path)
/** Opens Settings with its link, as a writer does. */
const goToSettings = async () => {
  fireEvent.click(screen.getAllByRole('link', { name: 'Settings' })[0])
  await screen.findByRole('button', { name: /Change folder/ })
}

beforeEach(() => {
  Object.assign(window, { __TAURI_INTERNALS__: { invoke: async () => null } })
  localStorage.clear()
  idbStore.clear()
  disk.folders.clear()
  disk.files.clear()
  disk.picked = null
  putJournal(A, 'Monday walk')
  putJournal(B, 'Night train')
  useSettingsStore.setState({ journalPath: '', recentJournals: [], privateMode: false, apiKey: '', sidebarCollapsed: false })
})
afterEach(() => {
  cleanup()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  window.history.replaceState(null, '', '/')
})

describe('Starting nopy', () => {
  it('remembers a journal that was changed to in Settings, and does not go back to the old one', async () => {
    /**
     * nopy keeps a list of the journals someone has opened, and offers them at
     * the next start. "Change folder…" in Settings opened a journal without
     * adding it. The list then held only the journal the writer had left, and
     * opening "the only journal there is" would have opened the wrong one.
     *
     * Input: open journal A from the launcher; change to B in Settings; close
     * nopy and start it again.
     * Expected: both journals are in the list, B first. nopy asks which one to
     * open, and shows nothing from A.
     */
    useSettingsStore.setState({ journalPath: A, recentJournals: [] })
    await startNopy()
    disk.picked = A
    fireEvent.click(screen.getByRole('button', { name: /Open other folder/ }))
    await screen.findByText('Monday walk')

    await goToSettings()
    disk.picked = B
    fireEvent.click(screen.getByRole('button', { name: /Change folder/ }))
    await waitFor(() => expect(useJournalStore.getState().entries.map((e) => e.title)).toEqual(['Night train']))
    await waitFor(() => expect(recents()).toEqual([B, A]))

    await startNopy()
    expect(await screen.findByText('Open a journal')).toBeInTheDocument()
    expect(recents()).toEqual([B, A])
    expect(screen.queryByText('Monday walk')).not.toBeInTheDocument()
  })
  it('opens the only journal without asking, and opens it once', async () => {
    /**
     * Most people have one journal, and a question with one answer only stands
     * between them and writing. Opening clears nopy's stores and reads the
     * folder again, so doing it twice at once could mix the two readings.
     *
     * Input: one journal in the list, also the one last used; start nopy.
     * Expected: a page with its entry, without the launcher having been there.
     * The folder was read for entries once, even though StrictMode runs effects
     * twice.
     */
    useSettingsStore.setState({ journalPath: A })
    useSettingsStore.getState().recordJournal(A)
    const sync = vi.spyOn(useJournalStore.getState(), 'syncFromDisk')

    await startNopy()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Monday walk')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New Entry/ })).toBeInTheDocument()
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('shows no page, and nothing to type in, until the journal is open', async () => {
    /**
     * nopy keeps a copy of the last journal it showed, and clears it before it
     * reads the folder. A page shown too early could show entries that are no
     * longer there, or take words that are then thrown away.
     *
     * Input: a copy with an entry that has since gone from the folder; start
     * nopy with a disk that does not answer yet; then let it answer.
     * Expected: while it waits, a screen reader hears that the journal is
     * opening, and there is no link, button or text box. After that the entry
     * in the folder is there and the old one is not.
     */
    idbStore.set('nopy-entries', [makeEntry({ id: 'gone', title: 'Thrown away' })])
    useSettingsStore.setState({ journalPath: A })
    useSettingsStore.getState().recordJournal(A)
    let answer = () => {}
    vi.mocked(exists).mockImplementationOnce(() => new Promise((resolve) => { answer = () => resolve(true) }))

    await startNopy()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Opening everyday'))
    for (const role of ['link', 'button', 'textbox']) expect(screen.queryByRole(role)).not.toBeInTheDocument()

    answer()
    expect(await screen.findByText('Monday walk')).toBeInTheDocument()
    expect(screen.queryByText('Thrown away')).not.toBeInTheDocument()
  })

  it.each([
    ['is gone', () => { disk.folders.delete(A); disk.files.clear() }, /could not find the folder of "everyday"/],
    ['cannot be read', () => { vi.mocked(readDir).mockRejectedValueOnce(new Error('Permission denied')) }, /could not read the folder.*Permission denied/],
  ])('explains itself when the folder %s, and keeps what it had stored', async (_, breakFolder, reason) => {
    /**
     * A journal can be on a disk that is not connected today. Nothing is wrong
     * with the writing, so nopy must not treat the journal as empty: it clears
     * its own copy only once it knows that it can read the folder.
     *
     * Input: one journal, last used, with a copy in nopy's own storage. Its
     * folder is missing, or refuses to be read. Start nopy.
     * Expected: the launcher with the reason; the copy, the list of journals
     * and the journal last used are as they were.
     */
    useSettingsStore.setState({ journalPath: A })
    useSettingsStore.getState().recordJournal(A)
    const copy = [makeEntry({ id: 'kept', title: 'Monday walk' })]
    idbStore.set('nopy-entries', copy)
    breakFolder()

    await startNopy()
    expect(await screen.findByRole('alert')).toHaveTextContent(reason)
    expect(screen.getByRole('button', { name: /Open other folder/ })).toBeInTheDocument()
    expect(idbStore.get('nopy-entries')).toBe(copy)
    expect(recents()).toEqual([A])
    expect(useSettingsStore.getState().journalPath).toBe(A)
  })

  it('asks when the only journal in the list is not the one last used', async () => {
    /**
     * People who changed journal in Settings before nopy remembered it still
     * have a list with only their old journal. nopy cannot tell which one they
     * mean, and must not open the old one by itself.
     *
     * Input: A in the list, B last used; start nopy.
     * Expected: the launcher asks, and nothing is opened.
     */
    useSettingsStore.setState({ journalPath: B })
    useSettingsStore.getState().recordJournal(A)
    await startNopy()
    expect(await screen.findByText('Open a journal')).toBeInTheDocument()
    expect(screen.queryByText('Monday walk')).not.toBeInTheDocument()
    expect(useSettingsStore.getState().journalPath).toBe(B)
  })
})
