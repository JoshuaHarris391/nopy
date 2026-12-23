import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'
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
            <Route path="/chat/:conversationId?" element={<ChatView />} />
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
  // An empty page has two "New conversation" buttons, which do the same.
  const [button] = await screen.findAllByRole('button', { name })
  await act(async () => { fireEvent.click(button) })
}
/** Go to the companion's page and open a conversation there: the one on the card with Continue, any other from the list. */
const open = async (id: string, title: string) => {
  if (!screen.queryByRole('heading', { name: 'Companion' })) await press('Come back')
  const name = new RegExp(`^${title}`)
  const button = await waitFor(() => {
    const card = screen.queryByRole('region', { name: 'Where you left off' })
    return card && within(card).queryByRole('heading', { name })
      ? within(card).getByRole('button', { name: 'Continue' })
      : screen.getByRole('button', { name })
  })
  await act(async () => { fireEvent.click(button) })
  await waitFor(() => expect(chat().visibleSessionId).toBe(id))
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

describe('A reply belongs to the conversation it was asked in', () => {
  it('lands in its own conversation while another is open and asking', async () => {
    /**
     * Replies take a while, so a writer may ask something in one conversation
     * and open another to wait. nopy used to write a reply into whichever
     * conversation was open. The first was left waiting for ever with its
     * input switched off, and its words could turn up in the second.
     *
     * Input: ask about work; open the conversation about Dad and ask there;
     * the second reply finishes first and the first one last.
     * Expected: each conversation holds its own question and reply, on screen
     * and in the saved file, and both can be written in again.
     */
    await openJournal(conversation('work', 'About work'), conversation('dad', 'About Dad'))
    renderApp()

    await open('work', 'About work')
    const aboutWork = await ask('Should I leave?')
    await then(() => aboutWork.say('What would '))

    await open('dad', 'About Dad')
    const aboutDad = await ask('Should I call him?')
    await then(() => { aboutWork.say('you '); aboutDad.say('What stops ') })
    expect(screen.queryByText(/What would/)).toBeNull()

    // Still arriving when the writer looks, with everything so far.
    await open('work', 'About work')
    await screen.findByText('What would you')
    expect(await input()).toBeDisabled()
    await open('dad', 'About Dad')

    await then(() => { aboutDad.say('you?'); aboutDad.finish() })
    await then(() => { aboutWork.say('gain?'); aboutWork.finish() })
    await screen.findByText('What stops you?')
    expect(await input()).toBeEnabled()

    await open('work', 'About work')
    await screen.findByText('What would you gain?')
    expect(await input()).toBeEnabled()
    expect((await saved('work')).slice(2)).toEqual(['Should I leave?', 'What would you gain?'])
    expect((await saved('dad')).slice(2)).toEqual(['Should I call him?', 'What stops you?'])
  })

  it('keeps arriving when the writer leaves the companion', async () => {
    /**
     * Reading an old entry while the companion thinks is an ordinary thing to
     * do. The reply belongs to the conversation and not to the page, so it
     * must neither stop nor be sent again.
     *
     * Input: ask, leave after the first words, let the reply finish, return.
     * Expected: one request, the whole reply on the page, and a working input.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    const reply = await ask('Should I leave?')
    await then(() => reply.say('What would '))

    await press('Leave')
    await then(() => { reply.say('you gain?'); reply.finish() })
    await open('work', 'About work')

    await screen.findByText('What would you gain?')
    expect(await input()).toBeEnabled()
    expect(requests).toHaveLength(1)
  })

  it('stops with its conversation, or with the journal it belongs to', async () => {
    /**
     * Someone who deletes a conversation expects it gone, not brought back by
     * a reply that was still on its way. And opening another journal must not
     * wait for a slow provider, nor carry a reply into the new journal.
     *
     * Input: ask in two conversations. Delete one, then open another journal.
     * The provider goes on talking after both.
     * Expected: both requests are cancelled, and what the provider said
     * afterwards is nowhere. The deleted conversation is not in the file. The
     * other is, with the words that had arrived, and the new journal has no
     * conversations.
     */
    await openJournal(conversation('work', 'About work'), conversation('dad', 'About Dad'))
    renderApp()
    await open('dad', 'About Dad')
    const aboutDad = await ask('Should I call him?')
    await open('work', 'About work')
    const aboutWork = await ask('Should I leave?')
    await then(() => { aboutDad.say('What stops '); aboutWork.say('What would ') })

    await act(async () => { await chat().deleteSession('dad') })
    expect(aboutDad.cancelled()).toBe(true)
    await then(() => { aboutDad.say('you?'); aboutDad.finish() })
    await act(async () => { await switchJournal('/journals/travel') })
    expect(aboutWork.cancelled()).toBe(true)
    await then(() => { aboutWork.say('you gain?'); aboutWork.finish() })
    await settle()

    expect(disk.get(`${JOURNAL}/chat.ndjson`)).not.toContain('Should I call him?')
    expect((await saved('work')).slice(2)).toEqual(['Should I leave?', 'What would '])
    expect(chat().sessions).toEqual([])
    expect(JSON.stringify([...idb.values()])).not.toMatch(/you gain|stops you/)
    expect(requests).toHaveLength(2)
  })
})

describe('A conversation saved part-way through a reply', () => {
  it('opens with what had arrived, and can be written in', async () => {
    /**
     * nopy can be quit, or the computer can lose power, while a reply is
     * arriving. Nobody is going to finish that reply. A conversation that still
     * said it was arriving would keep its input switched off for good. Earlier
     * versions left some like that, so those must open too.
     *
     * Input: ask, then quit after the first words, and open what was saved.
     * Then a conversation left "arriving" with no words by an earlier version.
     * Expected: the first words are there, nothing is shown as arriving, and
     * both can be written in.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    const reply = await ask('Should I leave?')
    await then(() => reply.say('What would '))
    await savePending() // what closing the window does
    disk.set('/journals/restarted/chat.ndjson', disk.get(`${JOURNAL}/chat.ndjson`)!)

    await act(async () => { await switchJournal('/journals/restarted') })
    await open('work', 'About work')
    await screen.findByText('What would')
    expect(await input()).toBeEnabled()
    await press('Come back')

    const stuck = conversation('stuck', 'About sleep')
    stuck.messages.push(
      { id: 'q', role: 'user', content: 'Why am I tired?', timestamp: '2026-12-02T10:00:00.000Z' },
      { id: 'a', role: 'assistant', content: '', timestamp: '2026-12-02T10:00:00.000Z', streaming: true },
    )
    idb.set('chat:session:work', { ...stuck, id: 'work' })
    act(() => { useChatStore.setState({ activeSession: null, activeSessionId: null }) })
    await open('work', 'About work')
    await screen.findByText('Why am I tired?')
    expect(await input()).toBeEnabled()
    await ask('Is it the coffee?')
  })
})

describe('Turning on private mode', () => {
  it('ends the reply that is arriving, and does not ask for a title', async () => {
    /**
     * Private mode promises that nothing is sent from that moment on. The
     * first reply in a conversation is followed by a second request, for a
     * title, holding the start of what was said. A reply that is stopped must
     * not lead to that request, even when the provider had already finished
     * and says so a moment later.
     *
     * Input: start a conversation; turn on private mode after the first words;
     * the provider sends the rest anyway.
     * Expected: the request is cancelled and no other is made. The words that
     * had arrived are kept, in the page and the file. There is no notice,
     * because the writer asked for this.
     */
    await openJournal()
    renderApp()
    await press('New conversation')
    const reply = await ask('I had a hard day.')
    await then(() => reply.say('That sounds '))

    act(() => setPrivateMode(true))
    expect(reply.cancelled()).toBe(true)
    await then(() => { reply.say('tiring.'); reply.finish() })
    await settle()
    expect(requests).toHaveLength(1)
    expect(await saved(chat().activeSessionId!)).toEqual(['I had a hard day.', 'That sounds '])
    expect(useNotificationStore.getState().items).toEqual([])

    act(() => setPrivateMode(false))
    await open(chat().activeSessionId!, 'New conversation')
    await screen.findByText('That sounds')
    expect(await input()).toBeEnabled()
  })

  it('ends a title request, and a reply with no words yet leaves nothing behind', async () => {
    /**
     * The title request can itself be on its way when the switch is flipped,
     * and so can a reply in another conversation that has not said anything.
     *
     * Input: let the first reply finish, so that its title is asked for. Ask in
     * another conversation. Turn on private mode, then answer both.
     * Expected: both requests are cancelled, the title is not used, and the
     * second conversation ends with the writer's message, not an empty reply.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await press('New conversation')
    const reply = await ask('I had a hard day.')
    const first = chat().activeSessionId!
    await then(() => { reply.say('Tell me more.'); reply.finish() })
    await waitFor(() => expect(requests).toHaveLength(2))
    const title = requests[1]
    expect(title.kind).toBe('title')
    await open('work', 'About work')
    const aboutWork = await ask('Should I leave?')

    act(() => setPrivateMode(true))
    expect([title.cancelled(), aboutWork.cancelled()]).toEqual([true, true])
    await then(() => { title.finish('A hard day'); aboutWork.say('What would '); aboutWork.finish() })
    await settle()
    expect(chat().sessions.find((s) => s.id === first)!.title).toBe('New conversation')
    expect((await saved('work')).slice(2)).toEqual(['Should I leave?'])
    expect(requests).toHaveLength(3)
    expect(useNotificationStore.getState().items).toEqual([])
  })

  it('stops a message that is still being prepared', async () => {
    /**
     * Before a message is sent, nopy reads the entry, the profile and the
     * notes that go with it, which takes a moment. The switch can be flipped in
     * that moment, and even flipped back.
     *
     * Input: send a message and turn private mode on and off again before
     * anything has left the computer. Then turn it on and try to send.
     * Expected: no request. The first message is kept, so that it can be sent
     * again. The second is not added: nothing new starts in private mode.
     */
    useProfileStore.setState({ loaded: false })
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    const field = await input()
    fireEvent.change(field, { target: { value: 'Should I leave?' } })
    await act(async () => {
      fireEvent.keyDown(field, { key: 'Enter' })
      setPrivateMode(true)
      setPrivateMode(false)
    })
    await settle()
    expect(requests).toEqual([])
    expect((await saved('work')).slice(2)).toEqual(['Should I leave?'])

    act(() => setPrivateMode(true))
    const question = { id: 'q', role: 'user' as const, content: 'Anyone there?', timestamp: '2026-12-02T10:00:00.000Z' }
    expect(chat().startReply('work', question)).toBeNull()
    expect((await saved('work')).slice(2)).toEqual(['Should I leave?'])
  })
})

describe('Trying again', () => {
  it('sends a failed first message about an entry again, once', async () => {
    /**
     * A first message often fails for an everyday reason, such as no
     * connection. The writer should not have to type it again. The error used
     * to be stored as if the companion had said it, so later requests told the
     * provider that its last words were "I'm sorry, I encountered an error".
     *
     * Input: talk about an entry; the reply fails after a few words; press Try
     * again; it succeeds. Then ask something else.
     * Expected: one message from the writer and one reply. The second request
     * is the same as the first, entry included, and no request holds the error
     * or the failed reply.
     */
    await openJournal()
    renderApp()
    await press('Talk about Monday')
    await waitFor(() => expect(requests).toHaveLength(1))
    await then(() => { requests[0].say('A bruising '); requests[0].fail(new Error('The line went dead.')) })
    await screen.findByText(/The line went dead/)
    const id = chat().activeSessionId!
    expect(chat().activeSession!.messages.at(-1)).toMatchObject({ content: 'A bruising ', unfinished: 'failed' })

    await press('Try again')
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(requests[1].messages).toEqual(requests[0].messages)
    expect(requests[1].system).toBe(requests[0].system)
    expect(requests[1].system).toContain('The review went badly.')
    await then(() => { requests[1].say('What went badly?'); requests[1].finish() })
    await screen.findByText('What went badly?')
    expect(await saved(id)).toEqual(['Let\'s talk about "Monday"', 'What went badly?'])
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()

    await waitFor(() => expect(requests).toHaveLength(3)) // the title
    await ask('All of it.')
    const sent = JSON.stringify(requests.map((r) => [r.system, r.messages]))
    expect(sent).not.toMatch(/line went dead|A bruising/)
  })

  it('answers a stopped message after a restart, and lets the writer carry on instead', async () => {
    /**
     * Private mode can stop a reply before its first word. That leaves the
     * writer's message with no answer, which must still be possible to get
     * after closing nopy. Some people will write something else instead. The
     * provider then gets both messages as one, because some local models
     * refuse two in a row from the same side.
     *
     * Input: a message stopped by private mode; reopen the journal; Try again,
     * which fails with no words; write another message.
     * Expected: the button is there after reopening, and the last request ends
     * with one turn from the writer holding both messages, without the error.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    await ask('Should I leave?')
    act(() => setPrivateMode(true))
    await act(async () => { await switchJournal(JOURNAL) })
    act(() => setPrivateMode(false))
    await press('Come back')
    await open('work', 'About work')

    await press('Try again')
    await waitFor(() => expect(requests).toHaveLength(2))
    await then(() => requests[1].fail(new Error('The line went dead.')))
    await screen.findByText(/The line went dead/)

    const next = await ask('Or should I stay?')
    expect(next.messages).toHaveLength(3)
    expect(JSON.stringify(next.messages[2])).toContain('Should I leave?\\n\\nOr should I stay?')
    expect(JSON.stringify(next.messages)).not.toContain('line went dead')
  })
})

describe('A reply that is still appearing', () => {
  /** More words than the page writes out while a test looks at it. */
  const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ')
  const page = () => document.querySelector('.conversation-scroll')
  beforeEach(() => { vi.stubGlobal('matchMedia', realMatchMedia) })

  it.each([
    ['the reply fails', async (reply: SentRequest) => { await then(() => reply.fail(new Error('The line went dead.'))) }],
    ['private mode ends it', async () => {
      act(() => setPrivateMode(true))
      act(() => setPrivateMode(false))
      await open('work', 'About work')
    }],
    ['the writer leaves and comes back', async () => {
      await press('Leave')
      await open('work', 'About work')
    }],
    ['the writer sends the next message', async (reply: SentRequest) => {
      await then(() => reply.finish())
      await ask('And then?')
    }],
  ])('is all there at once when %s', async (_, happens) => {
    /**
     * The page writes a reply out word by word, slower than it arrives. That is
     * only for someone reading it as it comes. When it breaks off, or the
     * writer goes away or carries on, the rest must not trickle in.
     *
     * Input: 60 words that arrive at once, which take more than two seconds to
     * appear. Straight away one of four things happens.
     * Expected: the last words were not on the page before, and are after. All
     * of them were in the store from the start, so nothing is lost by closing nopy.
     */
    await openJournal(conversation('work', 'About work'))
    renderApp()
    await open('work', 'About work')
    const reply = await ask('Tell me.')
    await then(() => reply.say(`${words} `))
    expect(page()).not.toHaveTextContent('word50')
    expect(chat().activeSession!.messages.at(-1)!.content).toBe(`${words} `)

    await happens(reply)

    expect(page()).toHaveTextContent(words)
    expect(page()!.querySelector('.ink')).toBeNull()
  })
})
