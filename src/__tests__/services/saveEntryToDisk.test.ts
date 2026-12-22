import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { JournalEntry } from '../../types/journal'

/**
 * In-memory mock of @tauri-apps/plugin-fs. saveEntryToDisk reaches for these
 * functions via dynamic import, so vi.mock intercepts them at module-resolution
 * time. The factory closes over `mockFs`, which is initialised before the first
 * import of the mocked module, so the lazy closure sees a ready map.
 */
const mockFs = {
  files: new Map<string, string>(),
  dirs: new Set<string>(),
  reset() {
    this.files.clear()
    this.dirs.clear()
  },
}

vi.mock('@tauri-apps/plugin-fs', () => ({
  writeTextFile: vi.fn(async (path: string, contents: string) => {
    mockFs.files.set(path, contents)
  }),
  exists: vi.fn(async (path: string) => mockFs.files.has(path) || mockFs.dirs.has(path)),
  mkdir: vi.fn(async (path: string) => {
    mockFs.dirs.add(path)
  }),
  remove: vi.fn(async (path: string) => {
    mockFs.files.delete(path)
  }),
  readDir: vi.fn(async () => [...mockFs.files.keys()].map((path) => ({ name: path.split('/').pop() }))),
  readTextFile: vi.fn(async (path: string) => mockFs.files.get(path)),
}))

import { saveEntryToDisk, entryToMarkdown, loadEntriesFromDisk } from '../../services/fs'

const JOURNAL = '/tmp/test-journal'

function makeEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: 'test-id',
    title: 'My Test Entry',
    content: 'body',
    createdAt: '2026-06-29T09:00:00.000Z',
    updatedAt: '2026-06-29T09:30:00.000Z',
    mood: null,
    tags: [],
    summary: null,
    indexed: false,
    ...overrides,
  }
}

beforeEach(() => {
  mockFs.reset()
  mockFs.dirs.add(JOURNAL)
  vi.clearAllMocks()
  // hasFileSystem() checks for this on the window object.
  ;(globalThis as unknown as { window: { __TAURI_INTERNALS__?: object } }).window.__TAURI_INTERNALS__ = {}
})

afterEach(() => {
  delete (globalThis as unknown as { window: { __TAURI_INTERNALS__?: object } }).window.__TAURI_INTERNALS__
})

describe('saveEntryToDisk file names', () => {
  it('gives the second untitled entry of a day a number instead of the first one\'s file', async () => {
    /**
     * A file is named from the entry's title, or from its date when it has
     * none, so two untitled entries on one day want the same name. Writing
     * the second there would silently destroy the first. It gets a number,
     * and the writer is not asked anything.
     *
     * Setup: entry A lives at 2026-06-29.md.
     * Action: save a different, untitled entry B from the same day.
     * Expected: B is in 2026-06-29-2.md; A's file still holds A.
     */
    const entryA = makeEntry({ id: 'entry-a', title: '', content: 'A: first entry of the day', sourceFilename: '2026-06-29.md' })
    mockFs.files.set(`${JOURNAL}/2026-06-29.md`, entryToMarkdown(entryA))
    const entryB = makeEntry({ id: 'entry-b', title: '', content: 'B: second entry of the day' })

    const filename = await saveEntryToDisk(entryB, JOURNAL)

    expect(filename).toBe('2026-06-29-2.md')
    expect(mockFs.files.get(`${JOURNAL}/2026-06-29-2.md`)).toContain('B: second entry of the day')
    expect(mockFs.files.get(`${JOURNAL}/2026-06-29.md`)).toContain('A: first entry of the day')
  })

  it('moves an entry to a numbered name when its new title belongs to another entry', async () => {
    /**
     * Changing a title renames the file. If the new name is taken, writing
     * there would destroy the other entry; leaving the old file behind would
     * put one entry in two files.
     *
     * Setup: entry A at vacation.md, entry B at work.md.
     * Action: change B's title to "Vacation" and save it.
     * Expected: exactly two files: A untouched in vacation.md, and B in
     *   vacation-2.md with work.md gone.
     */
    const entryA = makeEntry({ id: 'entry-a', title: 'Vacation', content: 'A: the original vacation entry', sourceFilename: 'vacation.md' })
    const entryB = makeEntry({ id: 'entry-b', title: 'Work', content: 'B: the work entry', sourceFilename: 'work.md' })
    mockFs.files.set(`${JOURNAL}/vacation.md`, entryToMarkdown(entryA))
    mockFs.files.set(`${JOURNAL}/work.md`, entryToMarkdown(entryB))

    const filename = await saveEntryToDisk({ ...entryB, title: 'Vacation' }, JOURNAL)

    expect(filename).toBe('vacation-2.md')
    expect([...mockFs.files.keys()].sort()).toEqual([`${JOURNAL}/vacation-2.md`, `${JOURNAL}/vacation.md`])
    expect(mockFs.files.get(`${JOURNAL}/vacation.md`)).toContain('A: the original vacation entry')
    expect(mockFs.files.get(`${JOURNAL}/vacation-2.md`)).toContain('B: the work entry')
  })

  it('keeps a numbered name on later saves, even once the plain name is free', async () => {
    /**
     * A file name that changes by itself breaks anything pointing at the
     * file: a sync tool, a backup, a link in another app. The number stays
     * for as long as the title does.
     *
     * Setup: an entry titled "Walk" in walk-2.md; walk.md no longer exists.
     * Action: save it again with more text.
     * Expected: still walk-2.md, and no other file.
     */
    const entry = makeEntry({ title: 'Walk', content: 'Longer now', sourceFilename: 'walk-2.md' })
    mockFs.files.set(`${JOURNAL}/walk-2.md`, 'older text')

    expect(await saveEntryToDisk(entry, JOURNAL)).toBe('walk-2.md')
    expect([...mockFs.files.keys()]).toEqual([`${JOURNAL}/walk-2.md`])
    expect(mockFs.files.get(`${JOURNAL}/walk-2.md`)).toContain('Longer now')
  })

  it('re-saves an entry to its own existing file without error (no false positive)', async () => {
    /**
     * Only a DIFFERENT entry's file is off limits. Re-saving the same entry is
     * the normal autosave case and must overwrite its own file, otherwise
     * every edit would leave another numbered copy behind.
     *
     * Setup: 2026-06-29.md exists holding the entry's previous body.
     * Action: save the same entry (sourceFilename "2026-06-29.md") with new body.
     * Expected: resolves, returns "2026-06-29.md", and the file now holds the new body.
     */
    const entry = makeEntry({
      id: 'entry-a',
      title: '2026-06-29',
      content: 'updated body text',
      sourceFilename: '2026-06-29.md',
    })
    mockFs.files.set(`${JOURNAL}/2026-06-29.md`, '---\nold\n---\n\nold body')

    const result = await saveEntryToDisk(entry, JOURNAL, '2026-06-29.md')

    expect(result).toBe('2026-06-29.md')
    expect(mockFs.files.get(`${JOURNAL}/2026-06-29.md`)).toContain('updated body text')
  })

  it('writes a new file when the title slug is unique', async () => {
    /**
     * The happy path for a genuinely new entry: a title that does not collide
     * with anything on disk should write a fresh file named after its slug.
     *
     * Setup: empty journal folder.
     * Action: save a new entry titled "Vacation".
     * Expected: resolves, returns "vacation.md", and that file now exists.
     */
    const entry = makeEntry({ id: 'new-entry', title: 'Vacation', content: 'a fresh entry' })

    const result = await saveEntryToDisk(entry, JOURNAL)

    expect(result).toBe('vacation.md')
    expect(mockFs.files.get(`${JOURNAL}/vacation.md`)).toContain('a fresh entry')
  })

  it('loads an untitled entry back with an empty title', async () => {
    /**
     * The file has to be called something, but that name is not a title the
     * writer chose. Loading it into the title field would put words on the
     * page that nobody wrote.
     *
     * Input: save an untitled entry, then load the journal folder.
     * Expected: one entry, its title still empty, its text intact.
     */
    await saveEntryToDisk(makeEntry({ title: '', content: 'No title today' }), JOURNAL)

    const loaded = await loadEntriesFromDisk(JOURNAL)

    expect(loaded).toHaveLength(1)
    expect(loaded[0]).toMatchObject({ title: '', content: 'No title today', sourceFilename: '2026-06-29.md' })
  })
})
