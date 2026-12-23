import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within, cleanup, act } from '@testing-library/react'

/** In-memory stand-in for IndexedDB, which jsdom does not have. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/** Every address nopy asked for. The desktop app has two ways out: the window's own `fetch`, and this one through Rust. */
const asked = vi.hoisted(() => [] as string[])
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: vi.fn(async (url: string) => {
    asked.push(url)
    return Response.json({ data: [{ id: 'demo-model' }] })
  }),
}))

/** The writer's disk: one journal with one entry. */
const disk = vi.hoisted(() => new Map<string, string>())
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(async (path: string) => [...disk.keys()].some((file) => file === path || file.startsWith(`${path}/`))),
  mkdir: vi.fn(async () => {}),
  readDir: vi.fn(async (path: string) => [...disk.keys()]
    .filter((file) => file.startsWith(`${path}/`) && !file.slice(path.length + 1).includes('/'))
    .map((file) => ({ name: file.slice(path.length + 1) }))),
  readTextFile: vi.fn(async (path: string) => disk.get(path) ?? ''),
  remove: vi.fn(async (path: string) => { disk.delete(path) }),
  writeTextFile: vi.fn(async (path: string, text: string) => { disk.set(path, text) }),
}))

import App from '../../App'
import { entryToMarkdown } from '../../services/fs'
import { useChatStore } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry } from '../fixtures/insight'

const JOURNAL = '/Users/demo/everyday'
const NO_PROVIDER = {
  provider: 'anthropic', apiKey: '', openaiApiKey: '', openaiModel: '', veniceApiKey: '', veniceModel: '', localModel: '', privateMode: false,
} as const

const outside = () => asked.filter((url) => !['localhost', '127.0.0.1'].includes(new URL(url).hostname))
const askedForTheList = () => asked.filter((url) => url.includes('githubusercontent.com')).length

/** Opens nopy as a fresh start does, with its one journal. */
async function startNopy() {
  window.history.replaceState(null, '', '/')
  render(<App />)
  await screen.findByText('Monday walk')
}

/** Goes to a page and waits for words that only it has, and for what it asks for on arrival. */
async function visit(path: string, name: string) {
  await act(async () => {
    window.history.pushState(null, '', path)
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
  })
  await waitFor(() => expect(within(screen.getByRole('main')).getAllByText(name).length).toBeGreaterThan(0))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
}

beforeEach(() => {
  Object.assign(window, { __TAURI_INTERNALS__: { invoke: async () => null } })
  localStorage.clear()
  idbStore.clear()
  disk.clear()
  disk.set(`${JOURNAL}/entry.md`, entryToMarkdown(makeEntry({ id: 'walk', title: 'Monday walk', content: 'By the river.' })))
  asked.length = 0
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = input instanceof Request ? input.url : String(input)
    asked.push(url)
    return Response.json(url.includes('githubusercontent.com') ? { 'demo-model': { max_input_tokens: 123_000 } } : { data: [] })
  })
  useJournalStore.setState({ entries: [], loaded: false, lastError: null })
  useNavigationStore.setState({ entries: [], index: -1 })
  useModelCatalogStore.setState({ windows: {}, liveWindows: {}, loaded: false, fetching: false })
  useSettingsStore.setState({ ...NO_PROVIDER, journalPath: JOURNAL, recentJournals: [], sidebarCollapsed: false })
  useSettingsStore.getState().recordJournal(JOURNAL)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  window.history.replaceState(null, '', '/')
})

describe('What nopy asks other computers for by itself', () => {
  it.each([
    ['no provider', {}],
    // A key left over from before must not count: this person has chosen their own computer.
    ['a model on this computer', { provider: 'local', localModel: 'demo-model', localBaseUrl: 'http://localhost:1234/v1', apiKey: 'left over' }],
  ] as const)('is nothing at all with %s, on any page', async (_name, provider) => {
    /**
     * PRIVACY TEST: later work must not weaken it. nopy says that somebody
     * without an online AI provider contacts nobody. A request does not have to
     * carry any writing to break that: it tells the other side that nopy was
     * opened, and from where.
     *
     * Input: nopy is started and every page is visited, first with no provider
     * and then with a model that runs on the same computer.
     * Expected: no request to another computer. (With the local model there
     * are requests, all to this computer.)
     */
    useSettingsStore.setState(provider)
    await startNopy()
    await visit('/journal/books', 'Shelf')
    await visit('/journal/books/2025/3', 'Monday walk')
    await visit('/journal/list', 'All entries')
    await visit('/journal/walk', 'Talk it through')
    await visit('/chat', 'Conversations')
    const conversation = await useChatStore.getState().createSession()
    await visit(`/chat/${conversation}`, 'New conversation')
    await visit('/context', 'What nopy reads')
    await visit('/insights', 'Mood over time')
    await visit('/profile', 'Profile')
    await visit('/settings', 'Private mode')

    expect(outside()).toEqual([])
    expect(asked.length > 0).toBe('localModel' in provider)
  })

  it('is the list of model sizes once a hosted provider is set up, and then only once', async () => {
    /**
     * How much a hosted model can read decides how much of the journal goes
     * with a message, so somebody who uses one needs the public list of sizes.
     * It used to be asked for at the first visit to the companion, provider or
     * not. Now it waits for a provider, and must notice one that is set up
     * later: otherwise the sizes would be wrong until nopy is opened again.
     *
     * Input: the companion is visited without a provider. Then a key is
     * entered, and the companion and What nopy reads are visited again.
     * Expected: no request at first, one after the key, no second one, and the
     * size from the list is in use.
     */
    await startNopy()
    await visit('/chat', 'Conversations')
    expect(askedForTheList()).toBe(0)

    await visit('/settings', 'Private mode')
    act(() => useSettingsStore.setState({ apiKey: 'demo-key' }))
    expect(askedForTheList()).toBe(0)

    await visit('/chat', 'Conversations')
    expect(askedForTheList()).toBe(1)
    expect(useModelCatalogStore.getState().contextWindowFor('demo-model')).toBe(123_000)

    await visit('/context', 'What nopy reads')
    await visit('/chat', 'Conversations')
    expect(askedForTheList()).toBe(1)
  })
})
