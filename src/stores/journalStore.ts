import { create } from 'zustand'
import { get, set, del } from 'idb-keyval'
import type { JournalEntry } from '../types/journal'
import { saveEntryToDisk, deleteEntryFromDisk, loadEntriesFromDisk } from '../services/fs'
import {
  processAllEntries, processEntry,
  type ProcessedEntry, type IndexRunMode, type IndexProgress, type IndexRunSummary,
} from '../services/entryProcessor'
import { buildIndexHints, isWriterRated, isMoodCleared } from '../services/entryRecords'
import { CURRENT_INDEX_VERSION } from '../schemas/journal'
import { useSettingsStore } from './settingsStore'
import { saveToDiskAndReconcileFilename } from './diskSync'
import { registerSaver, savePending } from '../services/pendingSaves'
import { entryTitle } from '../utils/entryTitle'
import type { LlmConfig } from '../types/settings'

function getJournalPath(): string {
  return useSettingsStore.getState().journalPath
}

function entryChanged(a: JournalEntry, b: JournalEntry): boolean {
  return (
    a.content !== b.content ||
    a.title !== b.title ||
    a.summary !== b.summary ||
    a.indexed !== b.indexed ||
    JSON.stringify(a.tags) !== JSON.stringify(b.tags) ||
    JSON.stringify(a.mood) !== JSON.stringify(b.mood) ||
    (a.moodSource ?? null) !== (b.moodSource ?? null) ||
    (a.indexVersion ?? 0) !== (b.indexVersion ?? 0) ||
    (a.indexedHash ?? null) !== (b.indexedHash ?? null) ||
    JSON.stringify(a.insight ?? null) !== JSON.stringify(b.insight ?? null)
  )
}

/**
 * Every change to a file in the journal folder waits its turn here. Picking a
 * free file name is a look followed by a write, so two saves side by side
 * could both pick the same one.
 */
let diskQueue: Promise<unknown> = Promise.resolve()
function queueDiskWork<T>(work: () => Promise<T>): Promise<T> {
  const run = diskQueue.then(work)
  diskQueue = run.catch(() => {})
  return run
}
registerSaver(() => diskQueue)

/**
 * Entries whose latest version is not in their file yet, or could not be
 * written. The value marks which save is the latest. A sync must not replace
 * these with the older text on disk.
 */
const unwritten = new Map<string, symbol>()

/**
 * Queue a write of this entry's file. The entry is read when its turn comes,
 * not now: by then an earlier save may have given it a file name, or the
 * writer may have typed more.
 */
function writeEntry(id: string): Promise<void> {
  const journalPath = getJournalPath()
  const save = Symbol(id)
  unwritten.set(id, save)
  return queueDiskWork(async () => {
    const entry = useJournalStore.getState().entries.find((e) => e.id === id)
    // Deleted while it waited.
    if (entry) {
      await saveToDiskAndReconcileFilename({
        item: entry,
        oldFilename: entry.sourceFilename,
        journalPath,
        saveToDisk: saveEntryToDisk,
        idbKey: 'nopy-entries',
        getItems: () => useJournalStore.getState().entries,
        setItems: (items) => useJournalStore.setState({ entries: items }),
        setLastError: (message) => useJournalStore.setState({ lastError: message }),
        name: entryTitle(entry),
      })
    }
    if (unwritten.get(id) === save) unwritten.delete(id)
  })
}

interface JournalState {
  entries: JournalEntry[]
  loaded: boolean
  syncing: boolean
  lastError: string | null
  clearLastError: () => void
  loadEntries: () => Promise<void>
  addEntry: (entry: JournalEntry) => Promise<void>
  updateEntry: (id: string, updates: Partial<JournalEntry>) => Promise<void>
  deleteEntry: (id: string) => Promise<void>
  syncFromDisk: () => Promise<{ added: number; updated: number; removed: number }>
  /** Resolves with the entries whose markdown file could not be written (id → reason). */
  applyProcessedMetadata: (results: Map<string, ProcessedEntry>) => Promise<Record<string, string>>
  /**
   * Index the entries `mode` selects, saving each record as it comes back.
   * `within` limits the run to a subset (profile generation indexes only the
   * entries in its scope); by default it runs over the whole journal.
   */
  processEntries: (config: LlmConfig, mode: IndexRunMode, onProgress: IndexProgress, signal?: AbortSignal, within?: JournalEntry[]) => Promise<IndexRunSummary>
  /** Index one entry. Rejects with an AbortError when it is stopped, by `signal` or by private mode going on. */
  reindexEntry: (id: string, config: LlmConfig, signal?: AbortSignal) => Promise<void>
  clear: () => Promise<void>
}

export const useJournalStore = create<JournalState>()((setState, getState) => ({
  entries: [],
  loaded: false,
  syncing: false,
  lastError: null,

  clearLastError: () => setState({ lastError: null }),

  loadEntries: async () => {
    const entries = await get<JournalEntry[]>('nopy-entries')
    setState({ entries: entries ?? [], loaded: true })
  },

  addEntry: async (entry) => {
    console.log('[journalStore] addEntry: id', entry.id, '| content', entry.content.length, 'chars')
    const entries = [entry, ...getState().entries.filter((e) => e.id !== entry.id)]
    setState({ entries, lastError: null })
    // Queued before anything is awaited, so whoever leaves next (closing the
    // window, switching journal) can see there is a write to wait for.
    await Promise.all([set('nopy-entries', entries), writeEntry(entry.id)])
  },

  updateEntry: async (id, updates) => {
    console.log('[journalStore] updateEntry: id', id, '| updating keys', Object.keys(updates).join(', '))
    if (!getState().entries.some((e) => e.id === id)) return
    const entries = getState().entries.map((e) =>
      e.id === id ? { ...e, ...updates, updatedAt: new Date().toISOString() } : e
    )
    setState({ entries, lastError: null })
    await Promise.all([set('nopy-entries', entries), writeEntry(id)])
  },

  deleteEntry: async (id) => {
    console.log('[journalStore] deleteEntry: id', id)
    const entry = getState().entries.find((e) => e.id === id)
    const entries = getState().entries.filter((e) => e.id !== id)
    setState({ entries, lastError: null })
    const journalPath = getJournalPath()
    try {
      await Promise.all([
        set('nopy-entries', entries),
        queueDiskWork(() => deleteEntryFromDisk(id, journalPath, entry?.sourceFilename)),
      ])
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setState({ lastError: `Failed to delete entry from disk: ${msg}` })
      throw e
    }
  },

  syncFromDisk: async () => {
    const journalPath = getJournalPath()
    console.log('[sync] syncFromDisk called with journalPath:', journalPath)
    if (!journalPath) return { added: 0, updated: 0, removed: 0 }

    setState({ syncing: true })
    try {
      // Words on their way to the folder must be there before it is read.
      await savePending()
      const loadedFromDisk = await loadEntriesFromDisk(journalPath)
      // Two files carrying the same frontmatter id (a copied file, or a rename
      // whose old file was never removed) would otherwise both load and show
      // as duplicate entries that re-index can never reconcile. Keep the most
      // recently updated file per id, skip the rest, and say which files clash
      // so the writer can delete or rename one.
      const seen = new Map<string, JournalEntry>()
      const clashes = new Map<string, string[]>()
      for (const e of loadedFromDisk) {
        const prev = seen.get(e.id)
        if (!prev) { seen.set(e.id, e); continue }
        const keep = e.updatedAt > prev.updatedAt ? e : prev
        const drop = keep === e ? prev : e
        seen.set(e.id, keep)
        clashes.set(e.id, [...(clashes.get(e.id) ?? [prev.sourceFilename ?? '?']), e.sourceFilename ?? '?'])
        console.warn('[sync] Two files share entry id', e.id, '— using', keep.sourceFilename, 'and ignoring', drop.sourceFilename)
      }
      const diskEntries = [...seen.values()]
      if (clashes.size > 0) {
        const list = [...clashes.values()].map((files) => files.join(' and ')).join('; ')
        setState({ lastError: `Duplicate entry files found (same id): ${list}. Delete or rename the copy you don't want; only the newest is shown.` })
      }
      const existing = getState().entries

      // Index disk entries by ID and title
      const diskById = new Map(diskEntries.map((e) => [e.id, e]))
      const diskByTitle = new Map(diskEntries.filter((e) => e.title).map((e) => [e.title.toLowerCase(), e]))

      // Index existing entries by ID
      const existingById = new Map(existing.map((e) => [e.id, e]))

      let added = 0
      let updated = 0
      let removed = 0
      const result: JournalEntry[] = []

      // 1. Process disk entries: add new, update changed
      for (const diskEntry of diskEntries) {
        const match = existingById.get(diskEntry.id)
        if (match && unwritten.has(match.id)) {
          // Newer than its file: typed since the folder was read, or its save failed.
          result.push(match)
        } else if (match) {
          if (entryChanged(diskEntry, match)) {
            result.push(diskEntry)
            updated++
          } else {
            // Same entry, but the file may have been renamed outside the app:
            // the name on disk is the one every later save must target.
            result.push(match.sourceFilename === diskEntry.sourceFilename ? match : { ...match, sourceFilename: diskEntry.sourceFilename })
          }
        } else {
          result.push(diskEntry)
          added++
        }
      }

      // 2. Remove entries that are in IndexedDB but not on disk
      for (const entry of existing) {
        const onDisk = diskById.has(entry.id) || diskByTitle.has(entry.title.toLowerCase())
        if (!diskById.has(entry.id) && unwritten.has(entry.id)) {
          // Not gone: it has no file because it has not been written yet.
          result.push(entry)
        } else if (!onDisk) {
          removed++
          // Don't add to result — it's gone
        }
      }

      // Sort by createdAt descending
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

      setState({ entries: result })
      await set('nopy-entries', result)

      // Write back any new entries that lacked frontmatter (so they get IDs for
      // future syncs). This names the file after the entry's title, which
      // renames an import like "My Day.md" to "my-day.md".
      for (const diskEntry of diskEntries) {
        if (!existingById.has(diskEntry.id) && !clashes.has(diskEntry.id)) {
          try {
            await writeEntry(diskEntry.id)
          } catch (e) {
            // One file that cannot be rewritten must not abort the whole
            // sync: the entry is still loaded into memory.
            console.warn('[sync] Skipped frontmatter write-back for', diskEntry.sourceFilename, e)
          }
        }
      }

      console.log(`[sync] Complete: ${added} added, ${updated} updated, ${removed} removed`)
      return { added, updated, removed }
    } finally {
      setState({ syncing: false })
    }
  },

  applyProcessedMetadata: async (results) => {
    const writeErrors: Record<string, string> = {}
    if (results.size === 0) return writeErrors
    const now = new Date().toISOString()
    const entries = getState().entries.map((e) => {
      const meta = results.get(e.id)
      if (!meta) return e
      // The writer's own mood, or their choice to have none, always wins over
      // the indexer's estimate (which is still kept in insight.inferredMood);
      // a mood the indexer set last time is replaced by its fresh estimate.
      // Domains land in `tags`.
      const writersMood = isWriterRated(e) || isMoodCleared(e)
      return {
        ...e,
        mood: writersMood ? e.mood : meta.mood,
        moodSource: writersMood ? (e.moodSource ?? 'writer') : 'indexer',
        tags: meta.domains,
        summary: meta.summary,
        insight: meta.insight,
        indexed: true,
        indexVersion: CURRENT_INDEX_VERSION,
        indexModel: meta.indexModel,
        indexedHash: meta.indexedHash,
        updatedAt: now,
      }
    })
    setState({ entries })
    await set('nopy-entries', entries)
    for (const [id] of results) {
      const entry = entries.find((e) => e.id === id)
      if (!entry) continue
      try {
        await writeEntry(id)
      } catch (e) {
        // One entry's failed write must not stop the rest, but it must be
        // seen: the record lives only in the cache until its file is written,
        // and the cache is rebuilt from disk when the journal is reopened.
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[journalStore] Index record not written for', entry.sourceFilename, e)
        writeErrors[id] = msg
        setState({ lastError: `Insights for "${entryTitle(entry)}" are updated, but its file could not be written: ${msg}` })
      }
    }
    return writeErrors
  },

  processEntries: async (config, mode, onProgress, signal, within) => {
    // Private mode: never touch the LLM, even if a UI path slipped through.
    if (useSettingsStore.getState().privateMode) return { attempted: 0, indexed: 0, failed: [] }
    console.log('[process] processEntries called with journalPath:', getJournalPath(), 'entries:', getState().entries.length)
    const entries = within ?? getState().entries
    // Each record is saved (state, IndexedDB, markdown) the moment it comes
    // back, so stopping the run or quitting the app keeps what was done.
    const { attempted, indexed, failed } = await processAllEntries(entries, config, mode, onProgress, signal, {
      onRecord: async (id, record) => {
        const writeErrors = await getState().applyProcessedMetadata(new Map([[id, record]]))
        if (writeErrors[id]) throw new Error(`Read, but its file could not be written: ${writeErrors[id]}`)
      },
    })
    return { attempted, indexed, failed }
  },

  reindexEntry: async (id, config, signal) => {
    if (useSettingsStore.getState().privateMode) return
    const entry = getState().entries.find((e) => e.id === id)
    if (!entry) {
      console.warn('[journalStore] reindexEntry: entry not found', id)
      return
    }
    console.log('[journalStore] reindexEntry: id', id, '| content', entry.content.length, 'chars')
    // The page that holds the caller's Stop can be gone while this runs, so
    // private mode ends it from here.
    const controller = new AbortController()
    const stop = () => controller.abort()
    signal?.addEventListener('abort', stop)
    const unwatch = useSettingsStore.subscribe((s) => { if (s.privateMode) stop() })
    try {
      const meta = await processEntry(entry, config, controller.signal, buildIndexHints(getState().entries, entry))
      // A record that arrives after the stop is not saved.
      controller.signal.throwIfAborted()
      await getState().applyProcessedMetadata(new Map([[id, meta]]))
    } catch (e) {
      // Providers report a cancelled request as an ordinary failure.
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
      throw e
    } finally {
      unwatch()
      signal?.removeEventListener('abort', stop)
    }
  },

  clear: async () => {
    // Anything unsaved belongs to the journal being left.
    await savePending()
    unwritten.clear()
    setState({ entries: [], loaded: false })
    await del('nopy-entries')
  },
}))
