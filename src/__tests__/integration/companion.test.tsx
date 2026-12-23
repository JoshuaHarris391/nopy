import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'

/**
 * A pretend computer: `disk` is the journal folder and `idb` is the browser
 * database nopy uses as a cache. `requests` holds everything that was sent to
 * the AI provider. Only the provider's own library is replaced, so everything
 * between it and the page is the real code.
 *
 * Each request waits until the test answers it. A provider can be slow to hear
 * that it was cancelled, so this one keeps talking if the test tells it to.
 */
interface SentRequest {
  /** A reply arrives in pieces; a title comes back whole. */
  kind: 'reply' | 'title'
  system: string
  messages: { role: string; content: unknown }[]
  cancelled: () => boolean
  say: (words: string) => void
  finish: (text?: string) => void
  fail: (error: Error) => void
}
const { disk, idb, requests, Provider } = vi.hoisted(() => {
  type Ask = { system: unknown; messages: { role: string; content: unknown }[] }
  type Options = { signal?: AbortSignal }
  const requests: SentRequest[] = []
  const describeAsk = (request: Ask, options?: Options) => ({
    system: JSON.stringify(request.system),
    messages: request.messages,
    cancelled: () => options?.signal?.aborted ?? false,
  })
  class Provider {
    models = { list: async () => ({ data: [] }) }
    messages = {
      stream: (request: Ask, options?: Options) => {
        const listeners = new Map<string, (arg: unknown) => void>()
        const tell = (event: string, arg: unknown) => listeners.get(event)?.(arg)
        requests.push({
          kind: 'reply',
          ...describeAsk(request, options),
          say: (words) => tell('text', words),
          finish: () => tell('finalMessage', {}),
          fail: (error) => tell('error', error),
        })
        options?.signal?.addEventListener('abort', () => tell('abort', new Error('Request was aborted.')))
        return { on: (event: string, listener: (arg: unknown) => void) => { listeners.set(event, listener) } }
      },
      create: (request: Ask, options?: Options) => new Promise((resolve, reject) => {
        requests.push({
          kind: 'title',
          ...describeAsk(request, options),
          say: () => {},
          finish: (text) => resolve({ content: [{ type: 'text', text }], stop_reason: 'end_turn' }),
          fail: reject,
        })
        options?.signal?.addEventListener('abort', () => reject(new Error('Request was aborted.')))
      }),
    }
  }
  return { disk: new Map<string, string>(), idb: new Map<unknown, unknown>(), requests, Provider }
})
vi.mock('@anthropic-ai/sdk', () => ({ default: Provider }))
// Each call takes a moment, as the real database does, so that work which
// overlaps in the app overlaps here too.
const moment = () => new Promise((resolve) => setTimeout(resolve, 0))
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (k: unknown) => { await moment(); return idb.get(k) }),
  set: vi.fn(async (k: unknown, v: unknown) => { await moment(); idb.set(k, v) }),
  del: vi.fn(async (k: unknown) => { await moment(); idb.delete(k) }),
}))
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(async (p: string) => disk.has(p) || [...disk.keys()].some((k) => k.startsWith(`${p}/`))),
  readTextFile: vi.fn(async (p: string) => disk.get(p) ?? Promise.reject(new Error(`ENOENT: ${p}`))),
  writeTextFile: vi.fn(async (p: string, text: string) => { disk.set(p, text) }),
  mkdir: vi.fn(async () => {}),
  remove: vi.fn(async (p: string) => { disk.delete(p) }),
  readDir: vi.fn(async (dir: string) => [...disk.keys()]
    .filter((k) => k.startsWith(`${dir}/`) && !k.slice(dir.length + 1).includes('/'))
    .map((k) => ({ name: k.slice(dir.length + 1) }))),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => {}) }))

import { PrivateModeGuard } from '../../app/PrivateModeGuard'
import { ChatView } from '../../components/chat/ChatView'
import { flushChatSave } from '../../services/chatPersistence'
import { entryToMarkdown } from '../../services/fs'
import { switchJournal } from '../../services/journalSwitch'
import { savePending } from '../../services/pendingSaves'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ChatSession } from '../../types/chat'
import type { JournalEntry } from '../../types/journal'

const JOURNAL = '/journals/everyday'
const chat = () => useChatStore.getState()
const input = () => screen.findByPlaceholderText(/share what's on your mind/i)

/** A finished conversation, as chat.ndjson holds it. */
function conversation(id: string, title: string): ChatSession {
  return {
    id, title, summary: null, status: 'active', entryId: null, entryContextRef: null,
    createdAt: '2026-12-02T09:00:00.000Z', updatedAt: '2026-12-02T09:00:00.000Z',
    messages: [
      { id: `${id}-1`, role: 'user', content: 'An earlier question.', timestamp: '2026-12-02T09:00:00.000Z' },
      { id: `${id}-2`, role: 'assistant', content: 'An earlier answer.', timestamp: '2026-12-02T09:00:05.000Z' },
    ],
  }
}
const monday: JournalEntry = {
  id: 'mon', title: 'Monday', content: 'The review went badly.', sourceFilename: 'monday.md',
  createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z',
  mood: null, tags: [], summary: null, indexed: false,
}

/** Open a journal folder holding these conversations and one entry, as the launcher does. */
async function openJournal(...conversations: ChatSession[]) {
  disk.set(`${JOURNAL}/monday.md`, entryToMarkdown(monday))
  if (conversations.length) disk.set(`${JOURNAL}/chat.ndjson`, conversations.map((c) => JSON.stringify(c)).join('\n') + '\n')
  await switchJournal(JOURNAL)
}
/** What each side has said in a saved conversation, newest last. */
async function saved(id: string, journal = JOURNAL): Promise<string[]> {
  await savePending()
  const line = disk.get(`${journal}/chat.ndjson`)!.trim().split('\n').find((l) => (JSON.parse(l) as ChatSession).id === id)
  return (JSON.parse(line!) as ChatSession).messages.map((m) => m.content)
}

function Links() {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate('/elsewhere')}>Leave</button>
      <button onClick={() => navigate('/chat')}>Come back</button>
      <button onClick={() => navigate('/chat', { state: { talkAbout: 'mon' } })}>Talk about Monday</button>
    </>
  )
}
/** StrictMode runs every effect twice, as it does while developing nopy. */
function renderApp() {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/chat']}>
        <Links />
        <Routes>
          <Route element={<PrivateModeGuard />}>
            <Route path="/chat" element={<ChatView />} />
          </Route>
          <Route path="/journal" element={<p>The journal</p>} />
          <Route path="/elsewhere" element={<p>Another page</p>} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  )
}
/** Private mode can be switched from anywhere, so the tests do not go through a page. */
const setPrivateMode = (on: boolean) => useSettingsStore.getState().setPrivateMode(on)
const press = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name })
  await act(async () => { fireEvent.click(button) })
}
/** Click a conversation in the list and wait until it is the one showing. */
const open = async (id: string, title: string) => {
  await press(new RegExp(`^${title}`))
  await waitFor(() => expect(chat().activeSessionId).toBe(id))
}
/** What the "+" button does. */
const startNew = () => act(async () => { await chat().startConversation() })
/** Type a message, send it, and return the request it caused. */
const ask = async (text: string) => {
  const before = requests.length
  const field = await input()
  await waitFor(() => expect(field).toBeEnabled())
  await act(async () => { fireEvent.change(field, { target: { value: text } }) })
  await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
  await waitFor(() => expect(requests).toHaveLength(before + 1))
  return requests[before]
}
/** Something the provider does. */
const then = (work: () => unknown) => act(async () => { work(); await moment(); await moment() })
/** Long enough for anything that is still going to happen to have happened. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 40)) })

beforeEach(async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: 'made-up', sessionPanelCollapsed: false, privateMode: false })
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  useModelCatalogStore.setState({ loaded: true })
  useNotificationStore.setState({ items: [] })
  await chat().clear()
  await useJournalStore.getState().clear()
  disk.clear()
  idb.clear()
  localStorage.clear()
  requests.length = 0
})
afterEach(async () => {
  cleanup()
  await flushChatSave()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('The name of a conversation', () => {
  it('stays what the writer called it while a name is being generated', async () => {
    /**
     * After the first reply nopy asks the provider for a short name for the
     * conversation, which takes a few seconds. A writer who names it
     * themselves in that time has decided. The generated name used to arrive
     * afterwards and replace theirs.
     *
     * Input: a first exchange; rename the conversation while its name is being
     * generated; then the generated name arrives. A second conversation is
     * renamed before the first reply is finished.
     * Expected: both keep the writer's names, on screen and in the file, and
     * no name is asked for when there already is one.
     */
    await openJournal()
    renderApp()
    await startNew()
    const reply = await ask('I had a hard day.')
    const first = chat().activeSessionId!
    await then(() => { reply.say('Tell me more.'); reply.finish() })
    await waitFor(() => expect(requests).toHaveLength(2))
    await act(async () => { await chat().updateSessionTitle(first, 'Bad Tuesday') })
    await then(() => requests[1].finish('Work stress'))
    await settle()
    expect(chat().sessions.find((s) => s.id === first)!.title).toBe('Bad Tuesday')

    await startNew()
    const second = await ask('Another thing.')
    const id = chat().activeSessionId!
    await act(async () => { await chat().updateSessionTitle(id, 'The other thing') })
    await then(() => { second.say('Go on.'); second.finish() })
    await settle()
    expect(requests).toHaveLength(3)
    await savePending()
    expect(disk.get(`${JOURNAL}/chat.ndjson`)).toMatch(/"The other thing"[\s\S]*"Bad Tuesday"/)
    expect(disk.get(`${JOURNAL}/chat.ndjson`)).not.toContain('Work stress')
  })
})

describe('Words that have not been sent', () => {
  it('stay with the conversation they were written in', async () => {
    /**
     * A writer can stop half-way through a message to look at another
     * conversation. The words used to stay in the box whatever was open, so
     * pressing Enter sent them to the wrong one.
     *
     * Input: write half a message about work; open the conversation about Dad
     * and send something there; leave the companion; come back to work.
     * Expected: the box is empty for Dad, the one request does not hold the
     * words about work, and they are waiting in the box on return.
     */
    await openJournal(conversation('work', 'About work'), conversation('dad', 'About Dad'))
    renderApp()
    await open('work', 'About work')
    fireEvent.change(await input(), { target: { value: 'I think I should' } })

    await open('dad', 'About Dad')
    expect(await input()).toHaveValue('')
    const request = await ask('Should I call him?')
    expect(JSON.stringify(request.messages)).not.toContain('I think I should')

    await press('Leave')
    await press('Come back')
    await open('work', 'About work')
    expect(await input()).toHaveValue('I think I should')
  })
})
