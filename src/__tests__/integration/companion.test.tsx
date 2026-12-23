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
import { useNavigationStore } from '../../stores/navigationStore'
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
function renderApp(path = '/chat') {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <HistoryMirror />
        <Links />
        <Routes>
          <Route element={<PrivateModeGuard />}>
            <Route path="/chat/:conversationId?" element={<ChatView />} />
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
  const button = await screen.findByRole('button', { name })
  await act(async () => { fireEvent.click(button) })
}
/** Go to the companion's page and open a conversation from the list there. */
const open = async (id: string, title: string) => {
  if (!screen.queryByRole('heading', { name: 'Conversations' })) await press('Come back')
  await press(new RegExp(`^${title} .`))
  await waitFor(() => expect(chat().visibleSessionId).toBe(id))
}
/** Go to the box that starts a conversation. The next `ask` does it. */
const startNew = async () => {
  if (!screen.queryByRole('heading', { name: 'Conversations' })) await press('Come back')
  await input()
}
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

const realMatchMedia = window.matchMedia
beforeEach(async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  // Motion is turned off, so that words are there when they arrive. How they fade in is in arrivingWords.test.tsx.
  vi.stubGlobal('matchMedia', (query: string) => ({ ...realMatchMedia(query), matches: query.includes('reduced-motion') }))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: 'made-up', privateMode: false })
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  useModelCatalogStore.setState({ loaded: true })
  useNotificationStore.setState({ items: [] })
  useNavigationStore.setState({ entries: [], index: -1 })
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
  const line = () => screen.getByRole('group', { name: 'What the companion reads' })
  const sentence = () => within(line()).getByRole('button')
  const panel = () => screen.getByRole('dialog', { name: 'What goes with your words' })
  /** Press the sentence, read every row of the panel it opens, and close it again. */
  const everyName = () => {
    fireEvent.click(sentence())
    const rows = within(panel()).getAllByRole('term').map((term) => [term.textContent, [...term.nextElementSibling!.children].map((c) => c.textContent)])
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    return Object.fromEntries(rows) as Record<string, string[] | undefined>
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
  afterEach(() => useSettingsStore.setState({ modelContextWindowOverride: null, maxOutputTokens: 4096, localModel: '', localBaseUrl: 'http://localhost:1234/v1' }))

  it('is exactly what the next message carries, and what there was no room for', async () => {
    /**
     * The companion reads whatever the writer chose, in their order, until the
     * model's memory is full. An item that does not fit is skipped. The panel
     * behind the line has to say precisely that: a writer who sees "Dad" there
     * must be able to rely on the companion knowing about Dad, and one who does
     * not see something must be able to rely on it staying private.
     *
     * Input: a conversation about an entry, with five chosen items of which the
     * second is far too long, and a note that was not chosen. Read the line and
     * the panel, then send a message.
     * Expected: the line counts what fits. Each item is named in the panel's row
     * for it exactly when its text is in the request, and under "No room for"
     * when it was chosen and is not. The request has them in the chosen order,
     * then the entry. Each name leads to its page.
     */
    act(() => useContextStore.setState((s) => ({
      notes: [...s.notes, note('aunt', 'Aunt May', 'NOTE ON MAY'), note('secret', 'Not chosen', 'NOTE NOT CHOSEN')],
      injection: { ...s.injection, aunt: { id: 'aunt', injected: true, order: 4 } },
    })))
    renderApp()
    await open('mon', 'About Monday')
    expect(sentence()).toHaveTextContent('Also reads this entry, your profile, 2 notes and a summary of 1 entry · no room for 1 note')
    const shown = everyName()
    expect(shown).toEqual({
      'This entry': ['Monday'],
      'Your profile': ['15 December'],
      Notes: ['Dad', 'Aunt May'],
      'Recent entries': ['A summary of the last one with insights', 'With its date, title, mood and tags'],
      'This conversation': ['Everything said here'],
      'No room for': ['Everything'],
      'Sent to': ['Anthropic'],
    })

    fireEvent.click(sentence())
    const links = within(panel()).getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])
    expect(links).toEqual([
      ['Monday', '/journal/mon'], ['15 December', '/profile'], ['Dad', '/context'], ['Aunt May', '/context'],
      ['A summary of the last one with insights', '/journal/list'], ['Everything', '/context'], ['Change what nopy reads', '/context'],
    ])
    fireEvent.keyDown(panel(), { key: 'Escape' })

    const request = await ask('Hello.')
    const items: [row: string, name: string, text: string, chosen: boolean][] = [
      ['This entry', 'Monday', 'The review went badly.', true],
      ['Your profile', '15 December', 'PROFILE TEXT', true],
      ['Notes', 'Dad', 'NOTE ON DAD', true],
      ['Notes', 'Aunt May', 'NOTE ON MAY', true],
      ['Notes', 'Everything', 'LONG NOTE', true],
      ['Notes', 'Not chosen', 'NOTE NOT CHOSEN', false],
      ['Recent entries', 'A summary of the last one with insights', 'INDEX SUMMARY', true],
    ]
    for (const [row, name, text, chosen] of items) {
      const isSent = request.system.includes(text)
      expect([name, shown[row]?.includes(name) ?? false]).toEqual([name, isSent])
      expect([name, shown['No room for']!.includes(name)]).toEqual([name, chosen && !isSent])
    }
    expect(ascending(places(request, ['NOTE ON DAD', 'INDEX SUMMARY', 'PROFILE TEXT', 'NOTE ON MAY', 'The review went badly.']))).toBe(true)
  })

  it('counts the summaries that are sent, not the entries that are written', async () => {
    /**
     * Of the recent entries only a summary goes, with the date, title, mood and
     * tags. An entry nopy has not made insights for has no summary, so it is
     * passed over. The line must not claim it was read.
     *
     * Input: only the recent entries are chosen. Three entries: two with a
     * summary, and a newer one without.
     * Expected: the line says two, and the request holds two summaries and none
     * of the words of any entry.
     */
    const entry = (id: string, day: string, summary: string | null): JournalEntry =>
      ({ ...monday, id, title: id, content: `WORDS OF ${id}`, createdAt: `2026-12-${day}T09:00:00.000Z`, summary, indexed: !!summary })
    act(() => {
      useJournalStore.setState({ entries: [entry('one', '02', 'SUMMARY ONE'), entry('two', '03', 'SUMMARY TWO'), entry('three', '04', null)] })
      useContextStore.setState({ notes: [], injection: { [SYSTEM_INDEX_ID]: { id: SYSTEM_INDEX_ID, injected: true, order: 0 } } })
    })
    renderApp()
    await open('work', 'About work')
    expect(sentence().textContent).toBe('Also reads summaries of 2 entries')
    expect(everyName()['Recent entries']).toEqual(['Summaries of the last 2 with insights', 'With their dates, titles, moods and tags'])
    const { system } = await ask('Hello.')
    expect(system.match(/SUMMARY \w+/g)).toEqual(['SUMMARY TWO', 'SUMMARY ONE'])
    expect(system).not.toContain('WORDS OF')
  })

  it('follows every change at once', async () => {
    /**
     * The line is about the next message, so it is wrong as soon as anything
     * that message carries has changed, wherever the change was made.
     *
     * Input: with the conversation open, in turn: rename the entry; put
     * the profile in, before the note; replace the profile; delete the entry;
     * take everything out.
     * Expected: the line and the panel change with each one, and the requests
     * sent after the second and the last step agree with them. A deleted entry
     * keeps its name and is not a link.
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
    expect(sentence().textContent).toBe('Also reads this entry and 1 note')
    expect(everyName()).toMatchObject({ 'This entry': ['Monday'], Notes: ['Dad'] })

    await act(async () => { await useJournalStore.getState().updateEntry('mon', { title: 'The review' }) })
    expect(everyName()['This entry']).toEqual(['The review'])
    await act(async () => { await useContextStore.getState().applyShelf([SYSTEM_PROFILE_ID, 'dad']) })
    expect(sentence().textContent).toBe('Also reads this entry, your profile and 1 note')
    const first = await ask('Hello.')
    expect(ascending(places(first, ['PROFILE TEXT', 'NOTE ON DAD', '**The review**']))).toBe(true)
    await then(() => { first.say('Yes?'); first.finish() })

    act(() => useProfileStore.setState({ profile: { ...profile, createdAt: '2026-12-20T09:00:00.000Z' } }))
    expect(everyName()['Your profile']).toEqual(['20 December'])
    await act(async () => { await useJournalStore.getState().deleteEntry('mon') })
    expect(sentence().textContent).toBe('This entry was deleted, so it isn’t read. Also reads your profile and 1 note')
    expect(everyName()['This entry']).toEqual(['Monday', 'Deleted, so not read'])
    fireEvent.click(sentence())
    expect(within(panel()).queryByRole('link', { name: 'Monday' })).toBeNull()
    fireEvent.keyDown(panel(), { key: 'Escape' })

    await act(async () => { await useContextStore.getState().applyShelf([]) })
    expect(sentence().textContent).toBe('This entry was deleted, so it isn’t read. Reads only this conversation')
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
     * the line and the panel say that the first two messages have no room, and
     * the request does not hold them.
     */
    act(() => useContextStore.setState({ notes: [], injection: {}, loaded: true }))
    renderApp()
    await open('work', 'About work')
    expect(sentence().textContent).toBe('Reads only this conversation')
    const long = 'so '.repeat(15000)
    fireEvent.change(await input(), { target: { value: long } })
    expect(sentence().textContent).toBe('Reads only this conversation · no room for the first 2 messages')
    expect(everyName()['This conversation']).toEqual(['All but the first 2 messages'])
    const request = await ask(long)
    expect(JSON.stringify(request.messages)).not.toContain('An earlier')
  })

  it('counts only the messages the writer can see', async () => {
    /**
     * A conversation about an entry starts with a message nopy wrote. It is
     * sent like any other but not shown. When the oldest messages have no room
     * it is the first to go, and counting it would tell the writer that more of
     * their conversation is left out than really is.
     *
     * Input: a conversation about an entry, with nopy's opening message and one
     * reply. Type a message so long that neither has room, and send it.
     * Expected: the line speaks of one message, the only one on the page that
     * is left out. The request holds neither.
     */
    const aboutMonday = { ...conversation('mon', 'About Monday'), entryId: 'mon' }
    aboutMonday.messages[0].content = 'Let\'s talk about "Monday"'
    await openJournal(aboutMonday)
    act(() => useContextStore.setState({ notes: [], injection: {}, loaded: true }))
    renderApp()
    await open('mon', 'About Monday')
    const long = 'so '.repeat(15000)
    fireEvent.change(await input(), { target: { value: long } })
    expect(sentence().textContent).toBe('Also reads this entry · no room for the first message')
    expect(everyName()['This conversation']).toEqual(['All but the first message'])
    const request = await ask(long)
    expect(JSON.stringify(request.messages)).not.toMatch(/An earlier|talk about/)
  })

  it('says who receives the words', async () => {
    /**
     * Where the words go is the other half of the promise. "Local" is only a
     * kind of server: its address is typed, and can be another machine. That
     * machine is named, and never called this computer. An address can hold a
     * password, which has no place on the page.
     *
     * Input: a conversation with a hosted provider, then a local server on this
     * computer, on another machine, and at an address nobody can read.
     * Expected: the words below, on the line and in the panel.
     */
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    renderApp()
    await open('work', 'About work')
    const goesTo = async (settings: { provider?: 'anthropic' | 'local'; localModel?: string; localBaseUrl?: string }) => {
      await act(async () => useSettingsStore.setState(settings))
      return [line().lastElementChild!.textContent, ...everyName()['Sent to']!]
    }
    expect(await goesTo({ provider: 'anthropic' })).toEqual(['Sent to Anthropic', 'Anthropic'])
    expect(await goesTo({ provider: 'local', localModel: 'demo-model', localBaseUrl: 'http://localhost:1234/v1' }))
      .toEqual(['Stays on this computer', 'Nowhere. It stays on this computer.'])
    expect(await goesTo({ localBaseUrl: 'http://me:made-up@192.168.1.20:1234/v1' }))
      .toEqual(['Sent to 192.168.1.20', '192.168.1.20', 'http://192.168.1.20:1234'])
    expect(await goesTo({ localBaseUrl: 'not an address' })).toEqual(['Sent to the address in Settings', 'the address in Settings'])
  })

  it('gives the writer their place back', async () => {
    /**
     * Someone may look at what is sent in the middle of a sentence. When they
     * close the panel they should be able to go on typing. The page around the
     * message box can take focus itself, so a press on it is tried as well: a
     * browser moves focus there right after the press.
     *
     * Input: write some words, open the panel, press Escape. Open it again and
     * press the page.
     * Expected: both times the panel closes, the cursor is in the message box,
     * and the words are as they were.
     */
    renderApp()
    await open('work', 'About work')
    const box = await input()
    fireEvent.change(box, { target: { value: 'I was about to say' } })
    const look = () => { box.focus(); fireEvent.pointerDown(sentence()); sentence().focus(); fireEvent.click(sentence()) }

    look()
    expect(panel()).toHaveFocus()
    fireEvent.keyDown(panel(), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(box).toHaveFocus()

    look()
    const page = box.closest<HTMLElement>('[tabindex="-1"]')!
    fireEvent.pointerDown(page)
    page.focus()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(box).toHaveFocus())
    expect(box).toHaveValue('I was about to say')
  })
})

describe('Coming to the companion', () => {
  /** A conversation the writer last wrote in on this day of December, at 9 in the morning. */
  const at = (id: string, title: string, day: number, hour = 9): ChatSession => {
    const when = new Date(2026, 11, day, hour).toISOString()
    const { messages, ...rest } = conversation(id, title)
    return { ...rest, createdAt: when, updatedAt: when, messages: messages.map((m) => ({ ...m, timestamp: when })) }
  }
  /** The list as it reads: under each heading, each row's name, time and line. */
  const listed = () => screen.queryAllByRole('list').map((list) => [
    list.previousElementSibling!.textContent, ...within(list).getAllByRole('button').map((b) => b.textContent).filter(Boolean),
  ])

  beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 23, 20, 30), toFake: ['Date'] }) })
  afterEach(() => { vi.useRealTimers() })

  it('lists every conversation by when the writer last wrote, and changes nothing', async () => {
    /**
     * The page is the writer's history of conversations: all of them in one
     * list, newest first, each known by something the writer said. Only
     * looking must not count as writing: a conversation that moved up the
     * list, or was sent, because it was looked at would be wrong. An empty
     * conversation is nothing to come back to, so it is not shown.
     *
     * Input: five conversations with the most recent in the middle of the
     * file, and an empty one that is newer still. Open the page, then the
     * first conversation. Later, start a new one.
     * Expected: the list below, without the date nopy used to put in front of
     * a name. No request, and the file, the order and the dates are as they
     * were. Opening puts the cursor in the message box. A new conversation is
     * the empty one, and not another.
     */
    const review = at('b', '2026-12-15 — The review', 23, 15)
    review.messages[0].content = 'It *stung*.\n\nHe said it first.'
    const old = at('old', 'Last spring', 1)
    old.messages[0].timestamp = new Date(2025, 3, 9, 9).toISOString()
    await openJournal(at('a', 'About work', 3), review, at('e', 'The flat', 22), old, at('c', 'About Dad', 9), { ...at('d', 'New conversation', 23, 20), messages: [] })
    const before = { file: disk.get(`${JOURNAL}/chat.ndjson`), list: chat().sessions }
    renderApp()
    await screen.findByText('The review')
    expect(listed()).toEqual([
      ['Today', 'The review 3:00 pm You: It stung. He said it first.'],
      ['Yesterday', 'The flat 9:00 am You: An earlier question.'],
      ['December', 'About Dad Wed 9 You: An earlier question.', 'About work Thu 3 You: An earlier question.'],
      ['April 2025', 'Last spring Wed 9 You: An earlier question.'],
    ])

    await settle()
    await savePending()
    expect(chat().sessions).toEqual(before.list)
    expect(disk.get(`${JOURNAL}/chat.ndjson`)).toBe(before.file)
    expect(chat().activeSessionId).toBeNull()
    expect(requests).toEqual([])

    await press(/^The review/)
    await screen.findByRole('heading', { name: 'The review' })
    expect(await input()).toHaveFocus()

    await startNew()
    await ask('Something else.')
    expect(chat().activeSessionId).toBe('d')
  })

  it('keeps the order of writing when an earlier question is answered late', async () => {
    /**
     * A reply can take minutes, and the writer can leave its conversation
     * meanwhile and write in another. The list used to go by any change, so
     * the end of the late reply moved the older conversation to the top, away
     * from where the writer had just been.
     *
     * Input: ask about work at half past eight; five minutes later, ask in the
     * conversation about Dad; another five minutes later both are answered,
     * the one about work last.
     * Expected: Dad first, then work, each with its own words and the time
     * they were written.
     */
    await openJournal(at('work', 'About work', 3), at('dad', 'About Dad', 9))
    renderApp()
    await open('work', 'About work')
    const first = await ask('Should I leave?')
    vi.setSystemTime(new Date(2026, 11, 23, 20, 35))
    await open('dad', 'About Dad')
    const second = await ask('Should I call him?')
    vi.setSystemTime(new Date(2026, 11, 23, 20, 40))
    await then(() => { second.say('Perhaps.'); second.finish() })
    await then(() => { first.say('What would stay?'); first.finish() })
    await press('Come back')
    await screen.findByText('You: Should I leave?')
    expect(listed()).toEqual([['Today', 'About Dad 8:35 pm You: Should I call him?', 'About work 8:30 pm You: Should I leave?']])
  })

  it('finds the words in a list saved by an earlier version, once', async () => {
    /**
     * The list is saved apart from the conversations, so that nopy need not
     * read every one of them to show it. Lists saved until v0.11.2 do not say
     * what the writer said. The words are looked up the first time, after the
     * list is on the page. Someone can write in one of the conversations while
     * that goes on, and what they just wrote must win.
     *
     * Input: a list without the words. Hold up reading the conversation about
     * Dad; write in it; let the reading go on. Then start nopy again.
     * Expected: the words the writer just wrote, and those of the other
     * conversation. The next time they are there at once, and no conversation
     * is read for them. The journal's file is not touched by looking.
     */
    const { get } = await import('idb-keyval')
    const real = vi.mocked(get).getMockImplementation()!
    const [work, dad] = [at('work', 'About work', 3), at('dad', 'About Dad', 9)]
    await openJournal(work, dad)
    const old = chat().sessions.map((meta) => ({ ...meta, lastSaid: undefined }))
    /** Closing nopy and opening it again: only what was saved is left. */
    const startAgain = async () => {
      cleanup()
      await savePending()
      useChatStore.setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false })
      renderApp()
    }
    idb.set('chat:meta', old)
    let goOn = () => {}
    const held = new Promise<void>((resolve) => { goOn = resolve })
    let reads = 0
    vi.mocked(get).mockImplementation(async (key) => {
      const value = await real(key)
      if (key === 'chat:session:dad' && reads++ === 0) await held
      return value
    })
    await startAgain()
    await screen.findByRole('button', { name: /^About Dad/ })
    expect(screen.queryByText(/^You:/)).toBeNull()

    await open('dad', 'About Dad')
    const reply = await ask('He rang today.')
    await then(() => { reply.say('And?'); reply.finish() })
    await act(async () => { goOn(); await held })
    await press('Come back')
    await screen.findByText('You: An earlier question.')
    const words = [['Today', 'About Dad 8:30 pm You: He rang today.'], ['December', 'About work Thu 3 You: An earlier question.']]
    expect(listed()).toEqual(words)

    await savePending()
    const file = disk.get(`${JOURNAL}/chat.ndjson`)
    vi.mocked(get).mockClear()
    await startAgain()
    await screen.findByRole('button', { name: /^About Dad/ })
    expect(listed()).toEqual(words)
    await settle()
    expect(vi.mocked(get).mock.calls.flat().filter((key) => String(key).startsWith('chat:session:'))).toEqual([])
    expect(disk.get(`${JOURNAL}/chat.ndjson`)).toBe(file)
    vi.mocked(get).mockImplementation(real)
  })

  it('starts one conversation with the words in the box, however often Enter is pressed', async () => {
    /**
     * The page begins with a box, so that the first thing someone can do is
     * write. The conversation is made when they press Enter, which takes a
     * moment, and a finger can press twice. Two conversations with the same
     * words, or one message sent twice, would both be wrong.
     *
     * Input: open the page, write, press Enter twice; the reply arrives; go back.
     * Expected: the cursor was in the box from the start. One conversation,
     * one message, and the reply in it. Afterwards it is first in the list,
     * under Today, and the box is empty.
     */
    await openJournal(at('work', 'About work', 23, 15))
    renderApp()
    const box = await input()
    expect(box).toHaveFocus()
    fireEvent.change(box, { target: { value: 'I nearly didn’t go.' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(await screen.findByText('I nearly didn’t go.')).toBeInTheDocument()
    expect(await input()).toHaveValue('')
    await then(() => { requests[0].say('What changed your mind?'); requests[0].finish() })
    await screen.findByText('What changed your mind?')
    await settle()
    expect(requests.map((r) => r.kind)).toEqual(['reply', 'title'])
    expect(requests[0].messages).toHaveLength(1)
    expect(chat().sessions).toHaveLength(2)

    await press('Back to Conversations')
    await screen.findByRole('heading', { name: 'Conversations' })
    expect(listed()).toEqual([['Today', 'New conversation 8:30 pm You: I nearly didn’t go.', 'About work 3:00 pm You: An earlier question.']])
    expect(await input()).toHaveValue('')
  })

  it('keeps words that were not sent in the box, apart from every conversation', async () => {
    /**
     * Someone can stop half-way, look something up in another conversation or
     * on another page, and come back. The words wait where they were written.
     * In a conversation about something else they could be sent by mistake.
     * They also stay when a conversation cannot be made, because nothing is
     * worse than losing what was hard to write.
     *
     * Input: half a message in the box; open a conversation, write half a
     * message there; visit another page; come back. Then press Enter while
     * nothing can be saved.
     * Expected: each box has its own words. Nothing is sent, the words are
     * still in the box, and a notice says so.
     */
    await openJournal(at('work', 'About work', 3))
    renderApp()
    fireEvent.change(await input(), { target: { value: 'I have been thinking' } })
    await open('work', 'About work')
    expect(await input()).toHaveValue('')
    fireEvent.change(await input(), { target: { value: 'About the review' } })
    await press('Leave')
    await press('Come back')
    expect(await input()).toHaveValue('I have been thinking')
    await open('work', 'About work')
    expect(await input()).toHaveValue('About the review')

    await press('Come back')
    await settle()
    const { set } = await import('idb-keyval')
    vi.mocked(set).mockRejectedValueOnce(new Error('The disk is full.'))
    await act(async () => { fireEvent.keyDown(await input(), { key: 'Enter' }) })
    await settle()
    expect(chat().sessions).toHaveLength(1)
    expect(await input()).toHaveValue('I have been thinking')
    expect(requests).toEqual([])
    expect(useNotificationStore.getState().items.map((n) => n.title)).toEqual(['The conversation could not be started'])
  })

  it('says what goes with the words before there is a conversation', async () => {
    /**
     * The line under the box is a promise about the next message, and here
     * the next message starts a conversation. There is no entry and nothing
     * said before, so neither the line nor its panel may speak of them.
     *
     * Input: the page with nothing chosen for the companion to read. Open the
     * line's panel.
     * Expected: only the writer's words are read. The panel names who receives
     * them, and nothing about a conversation or an entry.
     */
    await openJournal(at('work', 'About work', 3))
    renderApp()
    await press('Reads only what you write')
    const panel = within(screen.getByRole('dialog', { name: 'What goes with your words' }))
    expect(panel.getByText('Sent to').nextElementSibling).toHaveTextContent('Anthropic')
    expect(panel.queryByText('This conversation')).toBeNull()
    expect(panel.queryByText('This entry')).toBeNull()
  })

  it('says what a conversation is about while the writer has said nothing in it', async () => {
    /**
     * "Talk it through" opens a conversation with a message that nopy writes.
     * Shown as "You: Let's talk about ..." it would put words in the writer's
     * mouth. The line under the name then says which entry it is about, in the
     * same words as the conversation itself.
     *
     * Input: conversations with only that message: about an entry, and about
     * one that was deleted.
     * Expected: both say what they are about, and neither says "You:".
     */
    const about = (id: string, title: string, entryId: string): ChatSession => {
      const session = at(id, title, 23)
      session.messages[0].content = `Let's talk about "${title}"`
      return { ...session, entryId }
    }
    await openJournal(about('m', 'Monday talk', 'mon'), about('g', 'Something else', 'gone'))
    renderApp()
    await screen.findByText('About “Monday”')
    expect(listed()).toEqual([['Today', 'Monday talk 9:00 am About “Monday”', 'Something else 9:00 am About an entry that was deleted']])
  })

  it('shows what the writer said as plain words, never as part of the page', async () => {
    /**
     * A message can be something hostile the writer pasted from a web page.
     * Shown as HTML it could load pictures or run code inside nopy. What is
     * plainly a tag is left out of the line. Whatever is not recognised as one
     * must show as the characters it is made of.
     *
     * Input: last messages with an image tag, and with a tag written in a way
     * that a browser accepts and the line does not recognise.
     * Expected: the words around the first; the second is there to read; and
     * there is no image.
     */
    const plain = at('a', 'About work', 23)
    plain.messages[0].content = 'Is this <img src="x" alt="bad"> yours?'
    const odd = at('b', 'About Dad', 22)
    odd.messages[0].content = 'Is this <img src="x" alt="bad" hidden> yours?'
    await openJournal(plain, odd)
    renderApp()
    expect(await screen.findByText('You: Is this yours?')).toBeInTheDocument()
    expect(screen.getByText('You: Is this <img src="x" alt="bad" hidden> yours?')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })

  it('goes back to the companion from a conversation, and no arrow leads into it again', async () => {
    /**
     * The arrow returns to where the writer came from and says where that is.
     * On the companion's page it must not then offer the conversation they
     * just left, or the two pages would send them round in circles. Someone
     * using the keyboard carries on from the conversation they were in.
     *
     * Input: open a conversation and press the arrow. Then open the page
     * straight at a conversation, with nothing before it, and press the arrow.
     * Expected: the companion's page without an arrow both times, and focus on
     * the button of the conversation just left.
     */
    await openJournal(at('work', 'About work', 3), at('dad', 'About Dad', 9))
    renderApp()
    await open('work', 'About work')
    await press('Back to Conversations')
    await screen.findByRole('heading', { name: 'Conversations' })
    await waitFor(() => expect(screen.getByRole('button', { name: /^About work/ })).toHaveFocus())
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()

    cleanup()
    renderApp('/chat/dad')
    await screen.findByRole('heading', { name: 'About Dad' })
    await press('Back to Conversations')
    await waitFor(() => expect(screen.getByRole('button', { name: /^About Dad/ })).toHaveFocus())
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()
  })

  it('never shows one conversation at the address of another', async () => {
    /**
     * nopy keeps one conversation open in memory, and the address says which
     * one the page is about. For a moment the two can differ. Private words
     * under the wrong name would be alarming, and a message could be sent to
     * the wrong conversation.
     *
     * Input: open the conversation about Dad. Make the store open the one
     * about work, as anything else in nopy could. Watch every change to the page.
     * Expected: the words about work are never on the page, and it settles on
     * the conversation about Dad again.
     */
    const work = conversation('work', 'About work')
    work.messages[1].content = 'WORDS ABOUT WORK'
    await openJournal(work, conversation('dad', 'About Dad'))
    renderApp('/chat/dad')
    await input()
    const seen: string[] = []
    const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ''))
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    await act(async () => { await chat().loadSession('work') })
    await waitFor(() => expect(chat().activeSessionId).toBe('dad'))
    await screen.findByText('An earlier answer.')
    observer.disconnect()
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.join()).not.toContain('WORDS ABOUT WORK')
  })

  it('takes the place of an address with no conversation behind it', async () => {
    /**
     * A conversation can be deleted while its page is open, and another journal
     * has other conversations. Its address then means nothing. An empty page,
     * or the old words still standing there, would be wrong.
     *
     * Input: open an address that never existed; delete the conversation that
     * is showing; change journal while a conversation is showing.
     * Expected: the companion's page each time, without the old words or an
     * arrow back to them.
     */
    const onCompanionPage = async () => {
      await screen.findByRole('heading', { name: 'Conversations' })
      expect(screen.queryByText('An earlier answer.')).toBeNull()
      expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()
    }
    await openJournal(at('work', 'About work', 3), at('dad', 'About Dad', 9))
    renderApp('/chat/never-was')
    await onCompanionPage()

    await open('dad', 'About Dad')
    await screen.findByText('An earlier answer.')
    await act(async () => { await chat().deleteSession('dad') })
    await onCompanionPage()

    await open('work', 'About work')
    await screen.findByText('An earlier answer.')
    await act(async () => { await switchJournal('/journals/travel') })
    await onCompanionPage()
    await screen.findByText(/Your conversations will be listed here/)
  })

  it('goes from an entry to its conversation, and back to the entry', async () => {
    /**
     * "Talk it through" is one step for the writer: from the entry to the
     * conversation about it. On the way nopy passes the companion's address,
     * which must not be left behind for Back to stop at.
     *
     * Input: on an entry, ask to talk about it. While the first reply is
     * arriving, press the arrow. Then the reply finishes. Ask again.
     * Expected: one opening message; the arrow leads to the entry; the reply is
     * whole, and nothing more is sent the second time.
     */
    await openJournal()
    renderApp('/journal/mon')
    await press('Talk about Monday')
    await waitFor(() => expect(requests).toHaveLength(1))
    await then(() => requests[0].say('What went '))
    await screen.findByText('What went')
    await press('Back to Entry')
    await screen.findByText('The entry')
    await then(() => { requests[0].say('badly?'); requests[0].finish() })

    await press('Talk about Monday')
    await screen.findByText('What went badly?')
    await settle()
    expect(requests.filter((r) => r.kind === 'reply')).toHaveLength(1)
    expect(chat().sessions).toHaveLength(1)
  })

  it('does not bring the writer back when they leave while a conversation is opening', async () => {
    /**
     * Opening an entry's conversation takes a moment, because nopy first reads
     * what is saved. Someone can go elsewhere in that moment, or turn on
     * private mode, which leaves the companion and must stop the message too.
     *
     * Input: ask to talk about an entry and leave at once. Then ask again and
     * turn on private mode at once.
     * Expected: the writer stays where they went. Leaving does not cancel what
     * they asked for, so one message is sent. Private mode sends none.
     */
    await openJournal()
    renderApp('/journal/mon')
    fireEvent.click(await screen.findByRole('button', { name: 'Talk about Monday' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    await settle()
    expect(screen.getByText('Another page')).toBeInTheDocument()
    const sent = requests.length
    expect(chat().sessions).toHaveLength(sent)

    for (const { id } of chat().sessions) await act(async () => { await chat().deleteSession(id) })
    fireEvent.click(screen.getByRole('button', { name: 'Talk about Monday' }))
    act(() => setPrivateMode(true))
    await settle()
    expect(screen.getByText('The journal')).toBeInTheDocument()
    expect(requests).toHaveLength(sent)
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
