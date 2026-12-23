import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'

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

import { HistoryMirror } from '../../app/HistoryMirror'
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
import { SYSTEM_INDEX_ID, SYSTEM_PROFILE_ID } from '../../types/context'
import type { ChatSession } from '../../types/chat'
import type { JournalEntry } from '../../types/journal'
import type { PsychologicalProfile } from '../../types/profile'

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
/** Stands in for Settings, and says which section it was opened at. */
function Settings() {
  return <p>Settings {useLocation().hash}</p>
}
/** StrictMode runs every effect twice, as it does while developing nopy. */
function renderApp() {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/chat']}>
        <HistoryMirror />
        <Links />
        <Routes>
          <Route element={<PrivateModeGuard />}>
            <Route path="/chat" element={<ChatView />} />
          </Route>
          <Route path="/journal" element={<p>The journal</p>} />
          <Route path="/journal/:id" element={<p>The entry</p>} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/elsewhere" element={<p>Another page</p>} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  )
}
/** Private mode can be switched from anywhere, so the tests do not go through a page. */
const setPrivateMode = (on: boolean) => useSettingsStore.getState().setPrivateMode(on)
const press = async (name: string | RegExp) => {
  // An empty page has two "New conversation" buttons, which do the same.
  const [button] = await screen.findAllByRole('button', { name })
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

describe('Without a provider', () => {
  beforeEach(() => useSettingsStore.setState({ apiKey: '' }))

  it('says what is missing, and starts the waiting entry once when that is put right', async () => {
    /**
     * The companion cannot answer until the writer has chosen where it runs.
     * The page used to say so with nothing to press. Someone who pressed "Talk
     * it through" on an entry must also learn that the entry is safe, and find
     * its conversation started when they return with a provider. Choosing a
     * provider is not a request to send anything, so Settings itself sends
     * nothing.
     *
     * Input: no provider; talk about an entry; go back to it; come to the
     * companion again and follow the link to Settings; add a provider there;
     * return, leave and return again.
     * Expected: no conversation can be made before that. One request, holding
     * the entry, and only on the first return.
     */
    await openJournal()
    renderApp()
    await screen.findByText('The companion isn’t set up yet.')
    expect(screen.queryByText(/Your entry is saved/)).toBeNull()

    await press('Talk about Monday')
    await screen.findByText(/Your entry is saved/)
    expect(screen.queryByRole('button', { name: 'New conversation' })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    await press('Back to the entry')
    await screen.findByText('The entry')

    await press('Come back')
    await screen.findByText(/Your entry is saved/)
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: 'Set up the companion' })) })
    await screen.findByText('Settings #provider')
    act(() => useSettingsStore.getState().setApiKey('made-up'))
    await settle()
    expect(requests).toEqual([])
    expect(chat().sessions).toEqual([])

    await press('Come back')
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].system).toContain('The review went badly.')
    await press('Leave')
    await press('Come back')
    await settle()
    expect(requests).toHaveLength(1)
    expect(chat().sessions).toHaveLength(1)
  })

  it('lets go of a waiting entry that is deleted, or when private mode is turned on', async () => {
    /**
     * Between asking to talk about an entry and setting up a provider the
     * writer can change their mind. Deleting the entry says that, and so does
     * private mode, which promises that nothing already asked for is sent
     * later.
     *
     * Input: ask to talk about an entry; turn private mode on and off; add a
     * provider; return. Then the same again, deleting the entry instead.
     * Expected: no request and no conversation either time.
     */
    await openJournal()
    renderApp()
    await press('Talk about Monday')
    await screen.findByText(/Your entry is saved/)
    await act(async () => { setPrivateMode(true) })
    await act(async () => { setPrivateMode(false); useSettingsStore.getState().setApiKey('made-up') })
    await press('Come back')
    await settle()

    act(() => useSettingsStore.getState().setApiKey(''))
    await press('Leave')
    await press('Talk about Monday')
    await screen.findByText(/Your entry is saved/)
    await press('Leave')
    await act(async () => { await useJournalStore.getState().deleteEntry('mon') })
    act(() => useSettingsStore.getState().setApiKey('made-up'))
    await press('Come back')
    await settle()
    expect(requests).toEqual([])
    expect(chat().sessions).toEqual([])
  })

  it('still opens earlier conversations, with a way to set up the companion in place of the box', async () => {
    /**
     * Someone who removes their key, or opens an old journal on a new computer,
     * can still read what was said. A message box that does nothing would be a
     * dead end, so a line with a link stands there instead.
     *
     * Input: no provider and one conversation; open it.
     * Expected: its messages, no message box, and the link to Settings.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    await screen.findByText('An earlier answer.')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'Set up the companion' })).toHaveAttribute('href', '/settings#provider')
    expect(await saved('work')).toEqual(['An earlier question.', 'An earlier answer.'])
  })
})

describe('What the companion is reading', () => {
  const note = (id: string, title: string, content: string) => ({
    id, title, content, tags: [], createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z',
  })
  const profile = {
    summary: 'Notices things late.', fullProfile: 'PROFILE TEXT', themes: [], createdAt: '2026-12-15T09:00:00.000Z',
    updatedAt: '2026-12-15T09:00:00.000Z', entriesAnalyzed: 3,
  } as unknown as PsychologicalProfile
  const strip = () => screen.getByRole('group', { name: 'What the companion reads' })
  /** The names on the line of the strip that starts with these words. */
  const names = (start: string) => {
    const line = [...strip().firstElementChild!.children].find((l) => l.textContent!.startsWith(start))
    return line ? [...line.querySelectorAll('.reading-strip-name')].map((n) => n.textContent) : []
  }
  /** Where each of these stands in a request. -1 when it is not there. */
  const places = (request: SentRequest, words: string[]) => words.map((w) => request.system.indexOf(w))
  const ascending = (list: number[]) => list.every((at, i) => at >= 0 && (i === 0 || at > list[i - 1]))

  beforeEach(async () => {
    // The companion's own instructions take about 14,500 tokens. This leaves
    // about 5,000 for the cards, and 10,000 if there are none and no older messages.
    useSettingsStore.setState({ modelContextWindowOverride: 26000, maxOutputTokens: 1000, contextBudget: 500000, journalIndexLimit: 30 })
    await openJournal(conversation('work', 'About work'), { ...conversation('mon', 'About Monday'), entryId: 'mon' })
    act(() => {
      useJournalStore.setState((s) => ({
        entries: [...s.entries, { ...monday, id: 'tue', title: 'Tuesday', summary: 'INDEX SUMMARY', indexed: true }],
      }))
      useProfileStore.setState({ profile, loaded: true })
      useContextStore.setState({
        loaded: true,
        notes: [note('dad', 'Dad', 'NOTE ON DAD'), note('long', 'Everything', 'LONG NOTE '.repeat(4000))],
        injection: {
          dad: { id: 'dad', injected: true, order: 0 },
          long: { id: 'long', injected: true, order: 1 },
          [SYSTEM_INDEX_ID]: { id: SYSTEM_INDEX_ID, injected: true, order: 2 },
          [SYSTEM_PROFILE_ID]: { id: SYSTEM_PROFILE_ID, injected: true, order: 3 },
        },
      })
    })
  })
  afterEach(() => useSettingsStore.setState({ modelContextWindowOverride: null, maxOutputTokens: 4096 }))

  it('is exactly what the next message carries, and what there was no room for', async () => {
    /**
     * The companion reads whatever the writer chose, in their order, until the
     * model's memory is full. An item that does not fit is skipped. The strip
     * under the header has to say precisely that: a writer who sees "Dad" there
     * must be able to rely on the companion knowing about Dad.
     *
     * Input: a conversation about an entry, with four chosen items of which the
     * second is far too long. Read the strip, then send a message.
     * Expected: the strip names the entry and three items in the chosen order,
     * and the long one as left out. The request holds those three in that
     * order, then the entry, and not the long one. Each name leads to its page.
     */
    renderApp()
    await open('mon', 'About Monday')
    expect(names('Reading')).toEqual(['Monday', 'Dad', '1 recent entry', 'Profile, 15 Dec'])
    expect(names('No room')).toEqual(['Everything'])
    const link = (name: string) => within(strip()).getByRole('link', { name }).getAttribute('href')
    expect(['Monday', 'Dad', '1 recent entry', 'Profile, 15 Dec', 'Change what the companion reads'].map(link))
      .toEqual(['/journal/mon', '/context', '/journal/list', '/profile', '/context'])

    const request = await ask('Hello.')
    expect(ascending(places(request, ['NOTE ON DAD', 'INDEX SUMMARY', 'PROFILE TEXT', 'The review went badly.']))).toBe(true)
    expect(request.system).not.toContain('LONG NOTE')
  })

  it('follows every change at once', async () => {
    /**
     * The strip is about the next message, so it is wrong as soon as anything
     * that message carries has changed, wherever the change was made.
     *
     * Input: with the conversation open, in turn: rename the entry; put
     * the profile in, before the note; replace the profile; delete the entry;
     * take everything out.
     * Expected: the strip changes with each one, and the requests sent after
     * the second and the last step agree with it. A deleted entry keeps its name
     * and is not a link.
     */
    const inConversation = conversation('mon', 'About Monday')
    inConversation.messages[0].content = 'Let\'s talk about "Monday"'
    await openJournal({ ...inConversation, entryId: 'mon' })
    act(() => useContextStore.setState({
      loaded: true, notes: [note('dad', 'Dad', 'NOTE ON DAD')], injection: { dad: { id: 'dad', injected: true, order: 0 } },
    }))
    act(() => useProfileStore.setState({ profile, loaded: true }))
    renderApp()
    await open('mon', 'About Monday')
    expect(names('Reading')).toEqual(['Monday', 'Dad'])

    await act(async () => { await useJournalStore.getState().updateEntry('mon', { title: 'The review' }) })
    expect(names('Reading')).toEqual(['The review', 'Dad'])
    await act(async () => { await useContextStore.getState().applyShelf([SYSTEM_PROFILE_ID, 'dad']) })
    expect(names('Reading')).toEqual(['The review', 'Profile, 15 Dec', 'Dad'])
    const first = await ask('Hello.')
    expect(ascending(places(first, ['PROFILE TEXT', 'NOTE ON DAD', '**The review**']))).toBe(true)
    await then(() => { first.say('Yes?'); first.finish() })

    act(() => useProfileStore.setState({ profile: { ...profile, createdAt: '2026-12-20T09:00:00.000Z' } }))
    expect(names('Reading')).toEqual(['The review', 'Profile, 20 Dec', 'Dad'])
    await act(async () => { await useJournalStore.getState().deleteEntry('mon') })
    expect(names('Reading')).toEqual(['Profile, 20 Dec', 'Dad'])
    expect(names('Deleted')).toEqual(['Monday'])
    expect(within(strip()).queryByRole('link', { name: 'Monday' })).toBeNull()

    await act(async () => { await useContextStore.getState().applyShelf([]) })
    expect(strip()).toHaveTextContent('Reading only this conversation')
    const last = await ask('And now?')
    expect(last.system).not.toMatch(/PROFILE TEXT|NOTE ON DAD|went badly/)
  })

  it('says when the start of a long conversation no longer fits', async () => {
    /**
     * A conversation can outgrow what the model can hold. The oldest messages
     * are then not sent, and without a word about it the companion would seem
     * to have forgotten them for no reason. A long message being written takes
     * room as well, so it counts before it is sent.
     *
     * Input: a short conversation; type a message of about 11,000 tokens; send.
     * Expected: nothing is left out at first. With the long message in the box
     * the strip says that the first two messages have no room, and the request
     * does not hold them.
     */
    act(() => useContextStore.setState({ notes: [], injection: {}, loaded: true }))
    renderApp()
    await open('work', 'About work')
    expect(names('No room')).toEqual([])
    const long = 'so '.repeat(15000)
    fireEvent.change(await input(), { target: { value: long } })
    expect(names('No room')).toEqual(['the first 2 messages here'])
    const request = await ask(long)
    expect(JSON.stringify(request.messages)).not.toContain('An earlier')
  })
})

describe('Coming to the companion', () => {
  it('opens the conversation last written in, ready to type, and changes nothing', async () => {
    /**
     * The page used to start empty, even with conversations waiting. The
     * writer most often wants to carry on where they stopped. Only looking
     * must not count as writing: a conversation that moved up the list, or was
     * sent, because it was looked at would be wrong.
     *
     * Input: three conversations, with the most recent in the middle of the
     * list, and an empty one that is newer still. Open the page.
     * Expected: the most recent one that holds messages is showing under its
     * name, without the date nopy used to put in front of it, and the cursor
     * is in the box. No request, and the file, the order and the dates are as
     * they were. The + button gives a new conversation, which stays open.
     */
    const at = (id: string, title: string, day: string) => ({ ...conversation(id, title), updatedAt: `2026-12-${day}T09:00:00.000Z` })
    await openJournal(
      at('a', 'About work', '03'), at('b', '2026-12-15 — The review', '15'), at('c', 'About Dad', '09'),
      { ...at('d', 'New conversation', '20'), messages: [] },
    )
    const before = { file: disk.get(`${JOURNAL}/chat.ndjson`), list: chat().sessions }
    renderApp()
    await screen.findByRole('heading', { name: 'The review' })
    expect(chat().activeSessionId).toBe('b')
    expect(await input()).toHaveFocus()
    expect(screen.getByRole('button', { name: /^The review/ })).toHaveAttribute('aria-current', 'true')
    await settle()
    await savePending()
    expect(chat().sessions).toEqual(before.list)
    expect(disk.get(`${JOURNAL}/chat.ndjson`)).toBe(before.file)
    expect(requests).toEqual([])

    await press('New conversation')
    await screen.findByRole('heading', { name: 'New conversation' })
    await settle()
    expect(chat().activeSessionId).toBe('d')
  })

  it('announces a failed reply only when its conversation is not on the page', async () => {
    /**
     * A failed reply says so where it stands, with a way to try again. A
     * notice as well told the writer the same thing twice. But a writer who has
     * gone to read an entry, or opened another conversation, would not know,
     * so then a notice says it and names the conversation.
     *
     * Input: ask about work and let it fail; ask again, open the conversation
     * about Dad, and let that fail; ask about Dad, leave, and let that fail.
     * Expected: no notice for the first, and one each for the others, by name.
     */
    await openJournal(conversation('work', 'About work'), conversation('dad', '2026-12-02 — About Dad'))
    const notices = () => useNotificationStore.getState().items.map((n) => n.title)
    renderApp()
    await open('work', 'About work')
    const first = await ask('Should I leave?')
    await then(() => first.fail(new Error('The line went dead.')))
    await screen.findByText(/The line went dead/)
    expect(notices()).toEqual([])

    const second = await ask('Hello?')
    await open('dad', 'About Dad')
    await then(() => second.fail(new Error('The line went dead.')))
    await waitFor(() => expect(notices()).toEqual(['No reply in “About work”']))

    const third = await ask('Should I call him?')
    await press('Leave')
    await then(() => third.fail(new Error('The line went dead.')))
    await waitFor(() => expect(notices()).toEqual(['No reply in “About work”', 'No reply in “About Dad”']))
  })
})

describe('The list of conversations in a narrow window', () => {
  const realMatchMedia = window.matchMedia
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      ...realMatchMedia(query), matches: query.includes('1023px'),
    })) as typeof window.matchMedia
  })
  afterEach(() => { window.matchMedia = realMatchMedia })
  const list = () => screen.queryByRole('dialog', { name: 'Conversations' })
  const toggle = (name: string) => screen.getByRole('button', { name })

  it('opens over the page and is easy to leave, without changing the remembered choice', async () => {
    /**
     * Below 1024 pixels there is no room for the list beside the page. nopy
     * used to fold it by overwriting the writer's own choice, so it was still
     * folded in a wide window later. Folded, it was only 0 pixels wide, and Tab
     * walked through conversations nobody could see. While it covers the page
     * it is a layer of its own: Escape closes the top one only, Tab goes round
     * inside, and focus is never lost.
     *
     * Input: a narrow window; open the list; Shift+Tab; ask to delete a
     * conversation and press Escape; rename one and press Escape; Escape
     * again. Open it once more and press outside, then choose a conversation.
     * Expected: nothing of the list is on the page at first. Each Escape ends
     * only what is on top. Escape and a press outside return focus to the
     * toggle. Choosing closes the list and puts the cursor in the box.
     */
    await openJournal(conversation('work', 'About work'), conversation('dad', 'About Dad'))
    renderApp()
    await screen.findByRole('heading', { name: 'About work' })
    expect(screen.queryByRole('button', { name: /^About Dad/ })).toBeNull()

    fireEvent.click(toggle('Show conversations'))
    const row = screen.getByRole('button', { name: /^About work/ })
    expect(row).toHaveFocus()
    fireEvent.keyDown(row, { key: 'Tab', shiftKey: true })
    expect(list()).toContainElement(document.activeElement as HTMLElement)

    const escape = () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Delete About Dad' }))
    const question = screen.getByRole('dialog', { name: 'Delete this conversation?' })
    fireEvent.pointerDown(within(question).getByRole('button', { name: 'Cancel' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' })
    expect(within(question).getByRole('button', { name: 'Delete' })).toHaveFocus()
    escape()
    expect(screen.queryByRole('dialog', { name: 'Delete this conversation?' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Rename About Dad' }))
    escape()
    expect(screen.queryByRole('textbox', { name: 'Conversation title' })).toBeNull()
    expect(list()).toBeInTheDocument()
    escape()
    expect(list()).toBeNull()
    expect(toggle('Show conversations')).toHaveFocus()

    fireEvent.click(toggle('Show conversations'))
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'About work' }))
    expect(list()).toBeNull()
    expect(toggle('Show conversations')).toHaveFocus()

    fireEvent.click(toggle('Show conversations'))
    await open('dad', 'About Dad')
    expect(list()).toBeNull()
    expect(await input()).toHaveFocus()
    expect(useSettingsStore.getState().sessionPanelCollapsed).toBe(false)
  })
})
