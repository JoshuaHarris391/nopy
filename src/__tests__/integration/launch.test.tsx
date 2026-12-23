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
})
