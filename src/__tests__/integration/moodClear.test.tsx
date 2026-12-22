import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/** jsdom has no IndexedDB, so the journal store saves into this Map instead. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

import { EntryEditor } from '../../components/journal/EntryEditor'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry, makeInsight } from '../fixtures/insight'

const ID = '11111111-1111-1111-1111-111111111111'
const savedEntry = () => useJournalStore.getState().entries[0]

beforeEach(() => {
  idbStore.clear()
  useSettingsStore.setState({ journalPath: '/test/journal', privateMode: false })
  useJournalStore.setState({ entries: [makeEntry({ id: ID, mood: null, moodSource: null })], loaded: true, lastError: null })
  render(
    <MemoryRouter initialEntries={[`/journal/${ID}`]}>
      <Routes>
        <Route path="/journal/:id" element={<EntryEditor />} />
      </Routes>
    </MemoryRouter>,
  )
})
afterEach(() => cleanup())

describe('Rating the mood of an entry', () => {
  it('lets the writer take a mood back by pressing it again', async () => {
    /**
     * A mood is optional. Once a dot was pressed there was no way back to "no
     * mood", so one slip left a rating the writer never meant, and that rating
     * then counted in their insights.
     * Input: an entry with no mood. Press 7 and save, then press 7 and save.
     * Expected: the saved entry has mood 7, rated by the writer; then no mood.
     */
    fireEvent.click(screen.getByRole('radio', { name: '7 of 10, good' }))
    expect(screen.getByRole('radio', { name: '7 of 10, good' })).toBeChecked()
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    await waitFor(() => expect(savedEntry()).toMatchObject({ mood: { value: 7 }, moodSource: 'writer' }))

    fireEvent.click(screen.getByRole('radio', { name: '7 of 10, good' }))
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    await waitFor(() => expect(savedEntry().mood).toBeNull())
  })

  it('keeps a cleared mood empty when insights are updated afterwards', async () => {
    /**
     * Indexing estimates a mood for entries nobody rated. An entry whose mood
     * the writer took away is different: they have said they do not want one.
     * Both used to be saved the same way, so the next update put a mood back
     * that the writer had just removed.
     * Input: press 7 and save, press 7 again and save; then an update comes
     * back with an estimate of 8.
     * Expected: the entry still has no mood. The estimate is kept in the
     * entry's own record, where it is labelled as an estimate.
     */
    for (const expected of [7, null]) {
      fireEvent.click(screen.getByRole('radio', { name: '7 of 10, good' }))
      fireEvent.keyDown(window, { key: 's', metaKey: true })
      await waitFor(() => expect(savedEntry().mood?.value ?? null).toBe(expected))
    }

    await useJournalStore.getState().applyProcessedMetadata(new Map([[ID, {
      mood: { value: 8, label: 'good' }, domains: ['work'], summary: 'A day at work.',
      insight: makeInsight({ inferredMood: 8 }), indexModel: 'test', indexedHash: 'test',
    }]]))

    expect(savedEntry()).toMatchObject({ mood: null, moodSource: 'writer', insight: { inferredMood: 8 } })
  })

  it('moves through the dots with the arrow keys without rating anything', () => {
    /**
     * The ten dots are one stop for the Tab key, and the arrow keys move
     * between them, so someone using a keyboard is not made to press Tab ten
     * times to reach the text. Moving is only looking: the entry saves itself,
     * so a rating must not change until the writer presses Space or Enter.
     * Input: start on the first dot; press Right twice, then Left.
     * Expected: focus ends on 2, only that dot is a Tab stop, no dot is chosen.
     */
    screen.getByRole('radio', { name: '1 of 10, low' }).focus()
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
      fireEvent.keyDown(document.activeElement!, { key })
    }
    expect(screen.getByRole('radio', { name: '2 of 10, low' })).toHaveFocus()
    expect(screen.getAllByRole('radio').filter((dot) => dot.tabIndex === 0)).toHaveLength(1)
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  })
})
