import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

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

/**
 * Pretend we are inside Tauri with a journal on disk: the reveal helper is
 * spied on so the test asserts the wiring, not Finder.
 */
const { revealSpy } = vi.hoisted(() => ({ revealSpy: vi.fn(async () => {}) }))
vi.mock('../../services/fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/fs')>()),
  hasFileSystem: () => true,
  revealEntryOnDisk: revealSpy,
}))

import { EntryEditor } from '../../components/journal/EntryEditor'
import { useJournalStore } from '../../stores/journalStore'
import { useJournalNavStore } from '../../stores/journalNavStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry } from '../fixtures/insight'

/** The computer nopy runs on, as the browser names it. */
const onPlatform = (platform: string) => vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)

describe('Entry view: show the entry\'s file', () => {
  beforeEach(() => {
    idbStore.clear()
    vi.clearAllMocks()
    useJournalNavStore.getState().clear()
    useSettingsStore.setState({ journalPath: '/Users/me/journal', privateMode: false })
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it.each([
    ['MacIntel', 'Show in Finder'],
    ['Win32', 'Show in folder'],
    ['Linux x86_64', 'Show in folder'],
  ])('reveals the entry\'s markdown file from the entry\'s menu (%s: "%s")', (platform, label) => {
    /**
     * Each entry is a markdown file in the journal folder. An item in the
     * entry's menu opens that file's location so the writer can find it
     * outside the app. Finder is the Mac's own name for its file browser, so
     * other systems say "folder".
     * Input: an entry saved to disk as 2025-03-14-sunday-again.md; open it,
     * open its menu and click the item, on each system.
     * Expected: the item has that system's words, and the reveal helper is
     * called with that entry and the journal path.
     */
    onPlatform(platform)
    const entry = makeEntry({ id: 'e1', sourceFilename: '2025-03-14-sunday-again.md' })
    useJournalStore.setState({ entries: [entry], loaded: true, lastError: null })
    render(
      <MemoryRouter initialEntries={['/journal/e1']}>
        <Routes>
          <Route path="journal/:id" element={<EntryEditor />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Entry details' }))
    const button = screen.getByRole('button', { name: label })
    expect(button).not.toBeDisabled()
    fireEvent.click(button)
    expect(revealSpy).toHaveBeenCalledTimes(1)
    const [calledEntry, calledPath] = revealSpy.mock.calls[0] as unknown[]
    expect(calledEntry).toMatchObject({ id: 'e1', sourceFilename: '2025-03-14-sunday-again.md' })
    expect(calledPath).toBe('/Users/me/journal')
  })

  it('is disabled until the entry has been written to disk', () => {
    /**
     * A freshly synced or colliding entry may not have a file yet; the
     * button waits rather than revealing nothing.
     * Input: an entry with no sourceFilename, on a Mac.
     * Expected: "Show in Finder" is disabled and clicking does nothing.
     */
    onPlatform('MacIntel')
    useJournalStore.setState({ entries: [makeEntry({ id: 'e2', sourceFilename: undefined })], loaded: true, lastError: null })
    render(
      <MemoryRouter initialEntries={['/journal/e2']}>
        <Routes>
          <Route path="journal/:id" element={<EntryEditor />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Entry details' }))
    const button = screen.getByRole('button', { name: 'Show in Finder' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(revealSpy).not.toHaveBeenCalled()
  })
})
