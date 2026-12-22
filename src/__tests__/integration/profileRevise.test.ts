import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

/** jsdom has no IndexedDB, so the stores save into this Map instead. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/** The journal folder: path to text. */
const files = new Map<string, string>()
vi.mock('@tauri-apps/plugin-fs', () => ({
  writeTextFile: async (path: string, text: string) => { files.set(path, text) },
  readTextFile: async (path: string) => files.get(path) ?? '',
  readDir: async (dir: string) => [...files.keys()].filter((path) => path.startsWith(`${dir}/`)).map((path) => ({ name: path.slice(dir.length + 1) })),
  exists: async (path: string) => files.has(path) || [...files.keys()].some((file) => file.startsWith(`${path}/`)),
  mkdir: async () => {},
  remove: async (path: string) => { files.delete(path) },
}))

/**
 * Only the AI provider is replaced. A profile takes two requests: an overview
 * of everything, and the full text. `fullTextRequests` holds what was sent for
 * the full text, which is the one that Revise keeps short.
 */
const { fullTextRequests } = vi.hoisted(() => ({ fullTextRequests: [] as string[] }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    models = { list: async () => ({ data: [] }) }
    messages = {
      stream: (request: { system: unknown; messages: { content: unknown }[] }) => {
        const isFullText = JSON.stringify(request.system).includes('comprehensive psychological profile')
        if (isFullText) fullTextRequests.push(textOf(request.messages[0].content))
        let onText: (text: string) => void = () => {}
        return {
          on: (event: string, listener: (text: string) => void) => { if (event === 'text') onText = listener },
          finalMessage: async () => onText(isFullText ? '# The full text' : overview),
        }
      },
    }
  },
}))
const textOf = (content: unknown) => (typeof content === 'string' ? content : (content as { text: string }[]).map((part) => part.text).join('\n'))
const overview = JSON.stringify({
  summary: 'An overview.', themes: [{ theme: 'home', frequency: 4, description: 'd' }],
  cognitivePatterns: [], strengths: [], growthAreas: [], frameworkInsights: [], emotionalTrends: [],
})

import { useJournalStore } from '../../stores/journalStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { textFingerprint } from '../../services/entryRecords'
import type { JournalEntry } from '../../types/journal'
import { makeEntry } from '../fixtures/insight'

const JOURNAL = '/journal'
const PROFILE = `${JOURNAL}/profiles/profile.json`

/** An entry whose insights are about the words it has now. */
const read = (id: string, title: string, content: string, summary: string): JournalEntry => {
  const entry = makeEntry({ id, title, content, summary })
  return { ...entry, indexedHash: textFingerprint(entry) }
}
const river = read('river', 'River', 'Walked to the river.', 'A walk to the river helped.')
const kitchen = read('kitchen', 'Kitchen', 'Cooked with Mum.', 'Cooking with Mum was easy.')
/** The river entry after the writer changed it, and after insights were updated. */
const riverRewritten = read('river', 'River', 'I never got to the river.', 'Stayed at home and regretted it.')

/** Press Generate with "Revise" chosen, for a journal with these entries. */
async function revise(...entries: JournalEntry[]) {
  fullTextRequests.length = 0
  useJournalStore.setState({ entries, loaded: true })
  await useProfileStore.getState().generateProfile(entries, selectLlmConfig(useSettingsStore.getState()))
}
/** The part of a request that holds the entries the model has not read. The report before it covers all of them. */
const newRecords = () => fullTextRequests[0]?.split('# New entry records')[1] ?? ''
/** Forget everything but the files, then read them, as when the journal is opened. */
async function reopenFromFiles() {
  await useProfileStore.getState().clear()
  await useProfileStore.getState().loadProfileFromDisk()
}

beforeEach(async () => {
  idbStore.clear()
  files.clear()
  ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
  useSettingsStore.setState({
    provider: 'anthropic', apiKey: 'test', privateMode: false, journalPath: JOURNAL,
    profileScope: { kind: 'all' }, profileGenerationMode: 'incremental',
  })
  await useProfileStore.getState().clear()
})
afterEach(() => { delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ })

describe('Revising a profile after an entry was rewritten', () => {
  it('reads the rewritten entry again, once, and leaves the others alone', async () => {
    /**
     * "Revise" keeps a profile affordable by sending only what the last one
     * has not read. It went by which entries were read, not by what they said
     * at the time. An entry that was rewritten counted as read for ever, so
     * the full text kept describing words the writer had taken back.
     * Input: a profile of two entries, read back from its file as when the
     * journal is opened; rewrite one entry and update its insights; revise
     * twice.
     * Expected: the first revision sends the rewritten entry only, and says
     * that it takes the place of what was read before. The second has nothing
     * new to send.
     */
    await revise(river, kitchen)
    await reopenFromFiles()

    await revise(riverRewritten, kitchen)
    expect(newRecords()).toContain('Stayed at home and regretted it.')
    expect(newRecords()).toMatch(/rewritten.*replace.*"River"/i)
    expect(newRecords()).not.toContain('Cooking with Mum was easy.')

    await revise(riverRewritten, kitchen)
    expect(fullTextRequests).toHaveLength(0)
  })

  it('takes profiles from before this, or with a damaged list, as having read everything', async () => {
    /**
     * Profiles written by an older nopy do not say which words they read, so
     * there is nothing to compare with, and reading a whole journal again
     * because of an upgrade would cost money. People and other programs can
     * also change these files. A bad value in this one list must never take
     * the whole profile away. Once such a profile has been revised, later
     * rewrites are noticed.
     * Input: a profile whose file has no list, then one where it is nonsense;
     * revise with nothing changed; then rewrite an entry and revise again.
     * Expected: both load with their text. The first revision has nothing to
     * send, the second sends the rewritten entry.
     */
    for (const damaged of [undefined, 'nonsense', { river: 7 }]) {
      await useProfileStore.getState().clear()
      files.clear()
      await revise(river, kitchen)
      for (const [path, text] of files) {
        if (path.endsWith('.json')) files.set(path, JSON.stringify({ ...JSON.parse(text), analyzedHashes: damaged }))
      }
      await reopenFromFiles()
      expect(useProfileStore.getState().profile?.fullProfile).toBe('# The full text')

      await revise(river, kitchen)
      expect(fullTextRequests).toHaveLength(0)
      await revise(riverRewritten, kitchen)
      expect(newRecords()).toContain('Stayed at home and regretted it.')
    }
    expect(JSON.parse(files.get(PROFILE)!).analyzedEntryIds).toEqual(['river', 'kitchen'])
  })
})
