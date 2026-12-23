import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

/** jsdom has no IndexedDB, so the stores save into this Map instead. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/** The journal folder: path to text. Changing it here is what another program would do. */
const files = new Map<string, string>()
vi.mock('@tauri-apps/plugin-fs', () => ({
  writeTextFile: async (path: string, text: string) => { files.set(path, text) },
  readTextFile: async (path: string) => files.get(path) ?? '',
  readDir: async (dir: string) => [...files.keys()].map((path) => ({ name: path.slice(dir.length + 1) })),
  exists: async (path: string) => path === JOURNAL || files.has(path),
  mkdir: async () => {},
  remove: async (path: string) => { files.delete(path) },
}))

/** Only the provider is faked. `answer` is what the model replies to each request. */
const { answer } = vi.hoisted(() => ({ answer: vi.fn() }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: answer }
  },
}))

import { isInsightOutdated, needsInsight } from '../../services/entryRecords'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import type { JournalEntry } from '../../types/journal'
import { makeEntry } from '../fixtures/insight'

const JOURNAL = '/journal'
const TEXT = 'Walked to the river before work.\n\nIt helped.'

/** A valid index record. Its estimate of the entry's mood is 8. */
const record = {
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: JSON.stringify({
    mood: { value: 8, label: 'good' }, inferredMood: 8, domains: ['work'],
    summary: 'A walk to the river before work helped.', safety: { flag: 'none', evidence: null },
  }) }],
}

const store = () => useJournalStore.getState()
const entry = (id: string) => store().entries.find((e) => e.id === id)!
/** Press the update button. */
const updateInsights = () => store().processEntries(selectLlmConfig(useSettingsStore.getState()), 'needed', () => {})
/** The titles of the entries that were sent to the model. */
const sent = () => answer.mock.calls.map(([request]) => /Title: (.*)/.exec(request.messages[0].content)?.[1])

/** An entry as it is before its first indexing. */
const written = (overrides: Partial<JournalEntry>) => makeEntry({
  title: 'River', content: TEXT, mood: null, moodSource: null, tags: [], summary: null,
  indexed: false, insight: null, indexVersion: 0, indexModel: null, ...overrides,
})

/** Forget everything but the files, then read them, as on another computer. */
async function reopenFromFiles() {
  await store().clear()
  await store().syncFromDisk()
}

beforeEach(() => {
  idbStore.clear()
  files.clear()
  answer.mockReset().mockResolvedValue(record)
  ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
  useSettingsStore.setState({ provider: 'anthropic', apiKey: 'test', privateMode: false, journalPath: JOURNAL })
  useJournalStore.setState({ entries: [], loaded: true, lastError: null })
})
afterEach(() => { delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ })

describe('Knowing when insights no longer match an entry', () => {
  it('notices rewritten text, and only that, also after the entry is read back from its file', async () => {
    /**
     * The index keeps a summary and other findings for each entry. When the
     * entry is rewritten those describe words that are gone, so nopy keeps a
     * fingerprint of the text it read and compares. Only the words matter: a
     * new title, mood or date, or a stray space, is no reason to pay for
     * reading the entry again.
     * Input: index an entry; change everything but its words; rewrite it;
     * reopen the journal from its files; undo the rewrite; then change the
     * text in the file with another program and sync.
     * Expected: it needs insights after each rewrite and at no other time, and
     * reopening gives the same answer. Its old summary stays until replaced.
     */
    await store().addEntry(written({ id: 'a' }))
    expect(needsInsight(entry('a'))).toBe(true)
    await updateInsights()
    expect(needsInsight(entry('a'))).toBe(false)

    await store().updateEntry('a', {
      title: 'By the river', mood: { value: 3, label: 'low' }, moodSource: 'writer',
      createdAt: '2025-01-01T09:00:00.000Z', content: 'Walked to the river before work.  \n\nIt helped.\n',
    })
    expect(needsInsight(entry('a'))).toBe(false)

    await store().updateEntry('a', { content: 'Stayed in bed.' })
    expect(isInsightOutdated(entry('a'))).toBe(true)
    await reopenFromFiles()
    expect(needsInsight(entry('a'))).toBe(true)
    expect(entry('a').summary).toBe('A walk to the river before work helped.')

    await store().updateEntry('a', { content: TEXT })
    expect(needsInsight(entry('a'))).toBe(false)
    await reopenFromFiles()
    expect(needsInsight(entry('a'))).toBe(false)

    const [path, text] = [...files][0]
    files.set(path, text.replace('It helped.', 'It did not help.'))
    await store().syncFromDisk()
    expect(needsInsight(entry('a'))).toBe(true)
  })

  it('knows the text changed while the model was still reading it', async () => {
    /**
     * An answer can take half a minute, and the writer may keep typing. The
     * findings are about the text that was sent, so the fingerprint must be
     * too. Taking it from the entry as it is when the answer arrives would
     * mark words the model never saw as read.
     * Input: update insights; the writer adds a line before the answer comes.
     * Expected: the line is still there and the entry needs insights again.
     */
    await store().addEntry(written({ id: 'a' }))
    answer.mockImplementation(async () => {
      await store().updateEntry('a', { content: `${TEXT}\n\nThen it rained.` })
      return record
    })
    await updateInsights()

    expect(entry('a')).toMatchObject({ indexed: true, content: `${TEXT}\n\nThen it rained.` })
    expect(needsInsight(entry('a'))).toBe(true)
  })

  it('takes files from before fingerprints, or with a damaged one, as up to date', async () => {
    /**
     * Journals indexed by an older nopy have no fingerprint, so there is no
     * way to know whether an entry changed. Asking people to redo a whole
     * journal because they upgraded would cost them time and money. People and
     * other programs also edit these files, and a bad value must never stop an
     * entry from loading.
     * Input: an indexed file with no fingerprint, and one where it is a list.
     * Expected: both load with their findings, and neither needs insights.
     */
    for (const id of ['old', 'damaged']) await store().addEntry(makeEntry({ id, title: id }))
    const path = `${JOURNAL}/damaged.md`
    files.set(path, files.get(path)!.replace('indexed: true', 'indexed: true\nindexedHash: [1, 2]'))
    await reopenFromFiles()

    for (const id of ['old', 'damaged']) {
      expect(entry(id).insight).not.toBeNull()
      expect(needsInsight(entry(id))).toBe(false)
    }
  })
})

describe('Updating insights', () => {
  it('reads new and rewritten entries and leaves the rest alone', async () => {
    /**
     * Each entry read costs money, so the button must do exactly the entries
     * that need it. It used to skip rewritten ones and say all was up to date.
     * Input: one entry already read, one rewritten since, one new and one with
     * no text; press the button twice.
     * Expected: the rewritten and the new entry are sent, once each.
     */
    await store().addEntry(written({ id: 'current', title: 'Current' }))
    await store().addEntry(written({ id: 'rewritten', title: 'Rewritten' }))
    await updateInsights()
    await store().updateEntry('rewritten', { content: 'Something else.' })
    await store().addEntry(written({ id: 'new', title: 'New' }))
    await store().addEntry(written({ id: 'empty', title: 'Empty', content: ' \n' }))
    answer.mockClear()

    expect(await updateInsights()).toMatchObject({ attempted: 2, indexed: 2 })
    expect(sent().sort()).toEqual(['New', 'Rewritten'])
    expect(await updateInsights()).toMatchObject({ attempted: 0 })
  })

  it('estimates a mood only where the writer has not decided', async () => {
    /**
     * An entry with no mood can mean two things. Nobody rated it, and nopy may
     * fill in an estimate; or the writer took the mood away, and nopy must
     * not. The file has to say which, or the difference is lost when the
     * journal is opened again.
     * Input: one entry whose mood was cleared and one never rated; reopen the
     * journal from its files, then update insights, then reopen again.
     * Expected: the cleared one still has no mood; the other has the estimate.
     */
    await store().addEntry(written({ id: 'cleared', title: 'Cleared', moodSource: 'writer' }))
    await store().addEntry(written({ id: 'unrated', title: 'Unrated' }))
    await reopenFromFiles()
    await updateInsights()
    await reopenFromFiles()

    expect(entry('cleared')).toMatchObject({ mood: null, moodSource: 'writer', insight: { inferredMood: 8 } })
    expect(entry('unrated')).toMatchObject({ mood: { value: 8 }, moodSource: 'indexer' })
  })
})
