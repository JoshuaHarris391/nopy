import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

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

/** A raw-canvas animation loop; jsdom has no canvas. */
vi.mock('../../components/profile/LeafCatcherGame', () => ({ LeafCatcherGame: () => <div data-testid="game" /> }))

/**
 * Only the AI provider is replaced. `requests` holds everything that left the
 * machine, and each one waits until the test answers it. As in the real SDK, a
 * cancelled request fails with an ordinary error.
 */
interface SentRequest { answer: (text: string) => void; fail: (error: Error) => void }
const { requests } = vi.hoisted(() => ({ requests: [] as SentRequest[] }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    models = { list: async () => ({ data: [] }) }
    messages = {
      stream: (_request: unknown, options?: { signal?: AbortSignal }) => {
        let onText: (text: string) => void = () => {}
        const answered = new Promise<string>((resolve, reject) => {
          requests.push({ answer: resolve, fail: reject })
          options?.signal?.addEventListener('abort', () => reject(new Error('Request was aborted.')))
        })
        return {
          on: (event: string, listener: (text: string) => void) => { if (event === 'text') onText = listener },
          finalMessage: async () => { onText(await answered) },
        }
      },
    }
  },
}))

import { ProfileView } from '../../components/profile/ProfileView'
import { useJournalStore } from '../../stores/journalStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { PsychologicalProfile } from '../../types/profile'
import { makeEntry } from '../fixtures/insight'

const JOURNAL = '/journal'

const finished: PsychologicalProfile = {
  id: 'finished', createdAt: '2025-03-01T10:00:00.000Z', updatedAt: '2025-03-01T10:00:00.000Z',
  summary: 'The finished profile.', themes: [{ theme: 'work', frequency: 5, description: 'd' }],
  cognitivePatterns: [], strengths: [], growthAreas: [], frameworkInsights: [], emotionalTrends: [],
  averageMood: 6, avgEntryLength: 120, reflectionDepth: 'Medium', journalingStreak: 2,
  entriesAnalyzed: 1, fullProfile: null, scope: { kind: 'all' },
}

/** What the model answers to the first of a profile's two requests. The second is the full text. */
const overview = JSON.stringify({
  summary: 'A new summary.', themes: [{ theme: 'home', frequency: 4, description: 'd' }],
  cognitivePatterns: [], strengths: [], growthAreas: [], frameworkInsights: [], emotionalTrends: [],
})
/** Answer both requests of the run in progress, of which none has been answered yet. */
async function finishWriting(fullText: string) {
  await waitFor(() => expect(requests).toHaveLength(1))
  requests[0].answer(overview)
  await waitFor(() => expect(requests).toHaveLength(2))
  requests[1].answer(fullText)
}

const openPage = () => render(<MemoryRouter><ProfileView /></MemoryRouter>)
const button = (name: string | RegExp) => screen.queryByRole('button', { name })

beforeEach(async () => {
  idbStore.clear()
  files.clear()
  requests.length = 0
  ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
  useSettingsStore.setState({
    provider: 'anthropic', apiKey: 'test', privateMode: false, journalPath: JOURNAL,
    profileScope: { kind: 'all' }, profileGenerationMode: 'incremental',
  })
  useJournalStore.setState({ entries: [makeEntry({ id: 'read' })], loaded: true, lastError: null })
  await useProfileStore.getState().clear()
  useProfileStore.setState({ loaded: true, generating: false, ending: false, lastError: null })
  useNotificationStore.setState({ items: [] })
})
afterEach(() => {
  cleanup()
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__
})

describe('The Profile page before there is a profile', () => {
  it('says what a profile is, and leads to the one thing that is missing', () => {
    /**
     * This page used to open on a game with no explanation. A profile is a
     * personal thing, so the page has to say what it is and who decides about
     * it before anything is sent. What a writer can do next depends on what
     * they have: a provider first, then insights.
     * Input: no provider; then a provider, but an entry nobody has read; then
     * an entry that has insights.
     * Expected: the same two sentences each time, with a link to the provider
     * setting, then to Insights with the reason, then "Write my profile".
     * There is no Generate button and nothing is sent.
     */
    const twoSentences = () => {
      expect(screen.getByText(/^A profile is the companion's reading of your journal/)).toBeInTheDocument()
      expect(screen.getByText('It is written only when you ask, and you can remove it at any time.')).toBeInTheDocument()
      expect(button('Generate')).toBeNull()
    }
    useSettingsStore.setState({ apiKey: '' })
    openPage()
    twoSentences()
    expect(screen.getByRole('link', { name: 'Set up the companion' })).toHaveAttribute('href', '/settings#provider')
    cleanup()

    useSettingsStore.setState({ apiKey: 'test' })
    useJournalStore.setState({ entries: [makeEntry({ indexed: false, insight: null, indexVersion: 0 })] })
    openPage()
    twoSentences()
    expect(screen.getByText('It is written from your insights, and none of your entries have any yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Update insights' })).toHaveAttribute('href', '/insights')
    cleanup()

    useJournalStore.setState({ entries: [makeEntry()] })
    openPage()
    twoSentences()
    expect(button('Write my profile')).toBeEnabled()
    expect(requests).toHaveLength(0)
  })
})

describe('Removing a profile', () => {
  it('leaves nothing behind when the only profile is deleted', async () => {
    /**
     * The empty page promises that a profile can be removed at any time. It is
     * the most personal thing nopy writes, and it is kept in several places:
     * the app's own storage, a history folder, and the copy in use. If one of
     * them stayed, the profile would be back the next time the journal opens.
     * Input: a journal with one profile; delete it on the page; then read the
     * journal folder again, as opening the journal does.
     * Expected: no profile file is left, reading the folder finds none, and
     * the page is back at its two sentences with the keyboard on the button.
     */
    await useProfileStore.getState().addVersion({ ...finished, fullProfile: '# Finished' })
    expect([...files.keys()].filter((path) => path.includes('/profiles/'))).toHaveLength(4)
    openPage()
    fireEvent.click(screen.getByRole('button', { name: /^Profiles \(1\)/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete profile from 1 Mar 2025' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(button('Write my profile')).toHaveFocus())
    await waitFor(() => expect([...files.keys()]).toEqual([]))
    expect(await useProfileStore.getState().loadProfileFromDisk()).toBe(false)
    expect([...idbStore.keys()].filter((key) => String(key) !== 'nopy-profile-history')).toEqual([])
  })
})

describe('While a profile is being written', () => {
  it('shows how far it is with something to do, and then the profile', async () => {
    /**
     * Writing takes minutes. The page shows a small game for the wait, and the
     * writer has to see that something is happening and be able to end it. The
     * store keeps the last words of a run on screen for two more seconds, and
     * in that time there is nothing left to stop.
     * Input: no profile; press "Write my profile"; stop; press it again and
     * let the model answer.
     * Expected: progress, Stop and the game while it runs, with the keyboard
     * on Stop. After the stop, the page as before with the keyboard on its
     * button. After the answer, the new profile, and no Stop or game.
     */
    openPage()
    fireEvent.click(button('Write my profile')!)
    expect(await screen.findByText('Finding what recurs')).toBeInTheDocument()
    expect(screen.getByTestId('game')).toBeInTheDocument()
    expect(button('Stop')).toHaveFocus()

    fireEvent.click(button('Stop')!)
    await waitFor(() => expect(button('Write my profile')).toHaveFocus())
    expect(screen.queryByTestId('game')).toBeNull()

    requests.length = 0
    fireEvent.click(button('Write my profile')!)
    await finishWriting('# In full')
    expect(await screen.findByText('A new summary.')).toBeInTheDocument()
    await waitFor(() => expect(button('Generate')).toBeEnabled())
    expect(useProfileStore.getState().generating).toBe(true)
    expect(button('Stop')).toBeNull()
    expect(screen.queryByTestId('game')).toBeNull()
  })

  it('keeps the profile there is readable, and the run going when the page is left', async () => {
    /**
     * A writer with a profile may want to read it while the next one is
     * written, or go and write. The run belongs to the app, so the page only
     * shows it, and shows it again on return.
     * Input: a finished profile; press Generate; read the current one; leave
     * the page and come back; let the model answer.
     * Expected: it opens on the game; "Read the current one" shows the old
     * profile with progress and Stop still there; back on the page the run is
     * still shown, after one request; then the new profile takes over.
     */
    useProfileStore.setState({ profile: finished })
    openPage()
    fireEvent.click(button('Generate')!)
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(screen.getByTestId('game')).toBeInTheDocument()
    expect(screen.queryByText('The finished profile.')).toBeNull()

    fireEvent.click(button('Read the current one')!)
    expect(screen.getByText('The finished profile.')).toBeInTheDocument()
    expect(screen.queryByTestId('game')).toBeNull()
    expect(screen.getByTestId('profile-progress')).toBeInTheDocument()
    expect(button('Stop')).toBeInTheDocument()

    cleanup()
    openPage()
    expect(screen.getByTestId('profile-progress')).toBeInTheDocument()
    expect(requests).toHaveLength(1)

    await finishWriting('# In full')
    expect(await screen.findByText('A new summary.')).toBeInTheDocument()
  })

  it('shows progress without the game to someone who asked for less motion', async () => {
    /**
     * People can tell their computer that moving things on screen make them
     * unwell. For them the page must not start an animation, and must still
     * say how far the profile is.
     * Input: reduced motion is on; press "Write my profile".
     * Expected: progress and Stop, the text about what a profile is, no game.
     */
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {},
    }) as unknown as MediaQueryList)
    openPage()
    fireEvent.click(button('Write my profile')!)
    expect(await screen.findByTestId('profile-progress')).toBeInTheDocument()
    expect(button('Stop')).toBeInTheDocument()
    expect(screen.getByText(/^A profile is the companion's reading/)).toBeInTheDocument()
    expect(screen.queryByTestId('game')).toBeNull()
    useProfileStore.getState().stopGenerating()
    await waitFor(() => expect(button('Stop')).toBeNull())
    matchMedia.mockRestore()
  })

  it('leaves entries that need updating alone, and says so beforehand', async () => {
    /**
     * Reading an entry sends its words to the provider and costs money, so it
     * only happens when the writer asks for it. Writing a profile used to do
     * it on the side, for every entry that had never been read.
     * Input: one entry with insights and one without; press the button and let
     * the model answer.
     * Expected: the page says one entry needs updating and offers to do that
     * first. The run sends its own two requests and nothing about the entry,
     * which is still unread, and the profile says it is from one entry.
     */
    useJournalStore.setState({ entries: [makeEntry({ id: 'read' }), makeEntry({ id: 'unread', indexed: false, insight: null, indexVersion: 0 })] })
    openPage()
    expect(screen.getByTestId('needs-updating')).toHaveTextContent('1 entry needs updating. Update insights first')

    fireEvent.click(button('Write my profile')!)
    await finishWriting('# In full')
    expect(await screen.findByTestId('profile-written')).toHaveTextContent(/from 1 entry$/)
    expect(requests).toHaveLength(2)
    expect(useJournalStore.getState().entries.find((e) => e.id === 'unread')!.indexed).toBe(false)
  })

  it('keeps saying why a profile could not be written', async () => {
    /**
     * The notice about a failure goes away by itself. A writer who comes back
     * after a few minutes would find the page as if they had never asked.
     * Input: a finished profile; press Generate; the provider refuses; leave
     * the page and come back.
     * Expected: the old profile is still there, with the reason above it.
     */
    useProfileStore.setState({ profile: finished })
    openPage()
    fireEvent.click(button('Generate')!)
    await waitFor(() => expect(requests).toHaveLength(1))
    requests[0].fail(new Error('The provider is not available.'))
    await waitFor(() => expect(button('Stop')).toBeNull())
    cleanup()
    openPage()
    expect(screen.getByTestId('profile-error')).toHaveTextContent(/^The profile could not be written\. .+/)
    expect(screen.getByText('The finished profile.')).toBeInTheDocument()
  })
})
