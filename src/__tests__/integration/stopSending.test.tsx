import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/react'

/** jsdom has no IndexedDB, so the stores save into this Map instead. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/**
 * A stand-in for the AI provider. Only the Anthropic SDK is replaced, so the
 * stores, the indexer and the profile writer under test are the real ones.
 * `requests` holds everything that left the machine, and each one waits until
 * the test answers it. As in the real SDK, a cancelled request fails with an
 * ordinary error that does not say it was cancelled on purpose.
 */
interface SentRequest { system: string; answer: (text: string) => void }
const { requests, send } = vi.hoisted(() => {
  const requests: SentRequest[] = []
  const send = (request: { system: string }, options?: { signal?: AbortSignal }) => new Promise<string>((resolve, reject) => {
    requests.push({ system: request.system, answer: resolve })
    options?.signal?.addEventListener('abort', () => reject(new Error('Request was aborted.')))
  })
  return { requests, send }
})
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    models = { list: async () => ({ data: [] }) }
    messages = {
      create: async (request: { system: string }, options?: { signal?: AbortSignal }) => ({
        content: [{ type: 'text', text: await send(request, options) }], stop_reason: 'end_turn',
      }),
      stream: (request: { system: string }, options?: { signal?: AbortSignal }) => {
        let onText: (text: string) => void = () => {}
        const answered = send(request, options)
        return {
          on: (event: string, listener: (text: string) => void) => { if (event === 'text') onText = listener },
          finalMessage: async () => { onText(await answered) },
        }
      },
    }
  },
}))

import { PrivateModeSection } from '../../components/settings/sections/PrivateModeSection'
import { switchJournal } from '../../services/journalSwitch'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalStore } from '../../stores/journalStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import type { PsychologicalProfile } from '../../types/profile'
import { makeEntry } from '../fixtures/insight'

/** The profile the writer already has, from an earlier run. */
const finished: PsychologicalProfile = {
  id: 'finished', createdAt: '2025-03-01T10:00:00.000Z', updatedAt: '2025-03-01T10:00:00.000Z',
  summary: 'The finished profile.', themes: [{ theme: 'work', frequency: 5, description: 'd' }],
  cognitivePatterns: [], strengths: [], growthAreas: [], frameworkInsights: [], emotionalTrends: [],
  averageMood: 6, avgEntryLength: 120, reflectionDepth: 'Medium', journalingStreak: 2,
  entriesAnalyzed: 1, fullProfile: '# Finished',
}

/** What the model answers to the first of the profile's two requests. */
const newSummary = JSON.stringify({
  summary: 'A new summary.', themes: [{ theme: 'home', frequency: 4, description: 'd' }],
  cognitivePatterns: [], strengths: [], growthAreas: [], frameworkInsights: [], emotionalTrends: [],
})

const config = () => selectLlmConfig(useSettingsStore.getState())
const startProfile = () => useProfileStore.getState().generateProfile(useJournalStore.getState().entries, config())
const turnOnPrivateMode = () => fireEvent.click(screen.getByRole('switch', { name: 'Private mode' }))
/** Long enough for a request that should not happen to happen. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

beforeEach(() => {
  idbStore.clear()
  requests.length = 0
  useSettingsStore.setState({
    provider: 'anthropic', apiKey: 'test', privateMode: false, journalPath: '',
    profileScope: { kind: 'all' }, profileGenerationMode: 'full',
  })
  useJournalStore.setState({ entries: [makeEntry({ id: 'indexed' })], loaded: true, lastError: null })
  useProfileStore.setState({ profile: finished, versions: [], loaded: true, generating: false, phase: '' })
  useNotificationStore.setState({ items: [] })
  // Only Settings is on screen: the page that started the work has been left.
  render(<PrivateModeSection />)
})
afterEach(() => cleanup())

describe('Turning on private mode while nopy is working', () => {
  it('sends nothing more for a profile, and keeps the finished one', async () => {
    /**
     * Private mode promises that nothing more goes to an AI provider. Writing
     * a profile takes several requests over some minutes, so the writer can
     * easily start one, leave the page, and then switch private mode on. The
     * run must end there. It must also not save what it has so far, because
     * that would take the place of a complete profile.
     * Input: a finished profile; start another; turn on private mode while the
     * first request is being answered.
     * Expected: the run ends with one request sent, the finished profile is
     * still in use, and no error is shown, since the writer asked for this.
     */
    const run = startProfile()
    await waitFor(() => expect(requests).toHaveLength(1))

    turnOnPrivateMode()
    await settle()
    requests[0].answer(newSummary)
    await settle()
    expect(requests).toHaveLength(1)

    await run
    expect(useProfileStore.getState().profile).toEqual(finished)
    expect(useProfileStore.getState().versions).toEqual([])
    expect(useNotificationStore.getState().items).toEqual([])
  })
  it('does not ask again about an entry whose own insights were being updated', async () => {
    /**
     * An entry can be indexed on its own from the editor. When the model's
     * answer cannot be used, nopy sends the entry again with a note about what
     * was wrong, up to three times. By then the writer may have left the entry
     * for Settings, taking the editor's Stop button with them, so private mode
     * itself has to end the work.
     * Input: index one entry; turn on private mode; the model's answer, which
     * is not a record, arrives after that.
     * Expected: the entry is not sent a second time and is left as it was.
     */
    const before = useJournalStore.getState().entries
    const run = useJournalStore.getState().reindexEntry('indexed', config()).catch(() => {})
    await waitFor(() => expect(requests).toHaveLength(1))

    requests[0].answer('Sorry, I cannot do that.')
    turnOnPrivateMode()
    await settle()

    expect(requests).toHaveLength(1)
    await run
    expect(useJournalStore.getState().entries).toEqual(before)
  })
})

describe('Writing a profile without staying on its page', () => {
  it('writes one profile at a time, and can be stopped and started again from anywhere', async () => {
    /**
     * A profile takes minutes, so the run belongs to the app and not to the
     * Profile page: it carries on when the page is left, and other pages can
     * stop it. Two runs at once would cost twice as much and race to save.
     * Input: start a profile twice; stop it; start again straight away and
     * answer both requests.
     * Expected: the second start sends nothing. After the stop the finished
     * profile is still in use. The last run is saved and takes its place.
     */
    const first = startProfile()
    void startProfile()
    await waitFor(() => expect(requests).toHaveLength(1))
    await settle()
    expect(requests).toHaveLength(1)

    useProfileStore.getState().stopGenerating()
    await first
    expect(useProfileStore.getState().profile).toEqual(finished)

    const again = startProfile()
    await waitFor(() => expect(requests).toHaveLength(2))
    requests[1].answer(newSummary)
    await waitFor(() => expect(requests).toHaveLength(3))
    requests[2].answer('# New')
    await again
    expect(useProfileStore.getState().profile).toMatchObject({ summary: 'A new summary.', fullProfile: '# New' })
  })
})

describe('Changing journal while nopy is working', () => {
  it('sends no more of the journal that was left, whichever way the update began', async () => {
    /**
     * Updating insights sends entries to the AI provider one after another,
     * which can take many minutes. The writer may change journal meanwhile.
     * The rest of the old journal must then stay where it is: people keep
     * separate journals to keep things apart, and a paid provider charges for
     * every entry. The same goes for an update of one entry, which asks again
     * when it cannot use an answer.
     * Input: start an update of three entries; change journal while the first
     * is being read; the answer to it arrives after that. Then the same with an
     * update of a single entry.
     * Expected: each time one request was sent and no more follow, nothing is
     * shown as running, and the new journal holds nothing from the old one.
     */
    const { run, runEntry } = useIndexingStore.getState()
    const inOldJournal = ['one', 'two', 'three'].map((id) => makeEntry({ id }))
    const ways = [
      () => run((onProgress, signal) => useJournalStore.getState().processEntries(config(), 'all', onProgress, signal)),
      () => runEntry('one', (signal) => useJournalStore.getState().reindexEntry('one', config(), signal)),
    ]
    for (const start of ways) {
      requests.length = 0
      useJournalStore.setState({ entries: inOldJournal, loaded: true })
      const work = start()
      await waitFor(() => expect(requests).toHaveLength(1))

      await switchJournal('/journals/travel')
      requests[0].answer('This is not a record.')
      await settle()
      expect(requests).toHaveLength(1)

      await work
      expect(useIndexingStore.getState()).toMatchObject({ state: 'idle', entryRun: null })
      expect(useJournalStore.getState().entries).toEqual([])
    }
  })
})
