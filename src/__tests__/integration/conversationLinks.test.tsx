import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'

/**
 * A pretend computer: `disk` is the journal folder and `idb` is the browser
 * database nopy uses as a cache. Everything between them and the page is the
 * real code, so these tests see what a writer would.
 */
const { disk, idb, streamChatResponse } = vi.hoisted(() => ({
  disk: new Map<string, string>(),
  idb: new Map<unknown, unknown>(),
  streamChatResponse: vi.fn(),
}))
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
vi.mock('../../services/llm', async (importActual) => ({
  ...await importActual<typeof import('../../services/llm')>(),
  streamChatResponse,
  sendMessage: vi.fn(async () => 'A title'),
}))

import { ChatView } from '../../components/chat/ChatView'
import { flushChatSave } from '../../services/chatPersistence'
import { entryToMarkdown } from '../../services/fs'
import { switchJournal } from '../../services/journalSwitch'
import { conversationForEntry } from '../../services/conversationLinks'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { usePendingEntryStore } from '../../stores/pendingEntryStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ChatSession } from '../../types/chat'
import type { JournalEntry } from '../../types/journal'

const JOURNAL = '/journals/everyday'
const CHAT_FILE = `${JOURNAL}/chat.ndjson`

function makeEntry(id: string, title: string, content: string, sourceFilename: string): JournalEntry {
  return {
    id, title, content, sourceFilename,
    createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z',
    mood: null, tags: [], summary: null, indexed: false,
  }
}

/** A conversation exactly as v0.11 wrote it to chat.ndjson: a file name, and no entry id. */
function v011Line(id: string, fileName: string | null, title: string): string {
  return JSON.stringify({
    id, title: `About ${title}`, summary: null, status: 'active', entryContextRef: fileName,
    createdAt: '2026-12-02T09:00:00.000Z', updatedAt: '2026-12-02T09:00:00.000Z',
    messages: [
      { id: `${id}-1`, role: 'user', content: `Let's talk about "${title}"`, timestamp: '2026-12-02T09:00:00.000Z' },
      { id: `${id}-2`, role: 'assistant', content: 'Go on.', timestamp: '2026-12-02T09:00:05.000Z' },
    ],
  })
}

const chat = () => useChatStore.getState()
const journal = () => useJournalStore.getState()
const entry = (id: string) => journal().entries.find((e) => e.id === id)!
const linkOf = (id: string) => chat().sessions.find((s) => s.id === id)?.entryId
/** The system prompt of the most recent request to the companion. */
const lastPrompt = () => streamChatResponse.mock.calls.at(-1)![2] as string
const savedConversations = () => disk.get(CHAT_FILE)!.trim().split('\n')

/** Stands in for the editor: a button per entry, as "Talk it through" will be. */
function Entries() {
  const navigate = useNavigate()
  return journal().entries.map((e) => (
    <button key={e.id} onClick={() => navigate('/chat', { state: { talkAbout: e.id } })}>Talk about {e.id}</button>
  ))
}
function Links() {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate('/entries')}>Leave</button>
      <button onClick={() => navigate('/chat')}>Companion</button>
    </>
  )
}
/** StrictMode runs every effect twice, as it does while developing nopy. */
function renderApp(path = '/entries') {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Links />
        <Routes>
          <Route path="/entries" element={<Entries />} />
          <Route path="/chat/:conversationId?" element={<ChatView />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  )
}
const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name })[0]) })
}
const say = async (text: string) => {
  const input = await screen.findByPlaceholderText(/share what's on your mind/i)
  await act(async () => { fireEvent.change(input, { target: { value: text } }) })
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }) })
}

beforeEach(async () => {
  disk.clear()
  idb.clear()
  localStorage.clear()
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  streamChatResponse.mockReset()
  streamChatResponse.mockImplementation(async (...args: unknown[]) => {
    ;(args[5] as (text: string) => void)('I am listening.')
    await (args[6] as (text: string) => Promise<void>)('I am listening.')
  })
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: 'made-up', privateMode: false })
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  useModelCatalogStore.setState({ loaded: true })
  await chat().clear()
  await journal().clear()
})
afterEach(async () => {
  cleanup()
  await flushChatSave()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Put entries in the journal folder and open it, as the launcher does. */
async function openJournal(...entries: JournalEntry[]) {
  for (const e of entries) disk.set(`${JOURNAL}/${e.sourceFilename}`, entryToMarkdown(e))
  await switchJournal(JOURNAL)
}

describe('Talking about an entry', () => {
  it('starts one conversation, and opens the same one the next time', async () => {
    /**
     * Pressing the button on an entry used to start a new conversation every
     * time, so the list filled with copies. The first press should start one
     * and send its opening message. A later press should bring it back and
     * wait: sending again would spend the writer's money on a message they did
     * not write.
     *
     * Input: talk about an entry, leave, press again.
     * Expected: one request to the companion, holding the entry's text, and
     * the same conversation showing both times.
     */
    await openJournal(makeEntry('mon', 'Monday', 'The review went badly.', 'monday.md'))
    renderApp()

    await press('Talk about mon')
    await screen.findByText('I am listening.')
    const first = chat().activeSessionId
    expect(streamChatResponse).toHaveBeenCalledTimes(1)
    expect(lastPrompt()).toContain('The review went badly.')
    expect(chat().activeSession!.messages[0].content).toBe('Let\'s talk about "Monday"')

    await press('Leave')
    await press('Talk about mon')
    await screen.findByText('I am listening.')
    expect(chat().activeSessionId).toBe(first)
    expect(chat().sessions).toHaveLength(1)
    expect(streamChatResponse).toHaveBeenCalledTimes(1)
  })

  it('makes one conversation when the button is pressed twice quickly', async () => {
    /**
     * Opening means "look for a conversation, then make one if there is none".
     * Two presses close together could both look before either had made it.
     * Only the caller told `created: true` sends the opening message, so
     * exactly one of them may hear that.
     *
     * Input: ask for the same entry's conversation twice without waiting.
     * Expected: one conversation, and one `created: true`.
     */
    await openJournal(makeEntry('mon', 'Monday', 'Text', 'monday.md'))
    const [a, b] = await Promise.all([
      chat().openConversationForEntry(entry('mon')),
      chat().openConversationForEntry(entry('mon')),
    ])
    expect(a.id).toBe(b.id)
    expect([a.created, b.created]).toEqual([true, false])
    expect(chat().sessions).toHaveLength(1)
  })

  it('keeps entries with the same title apart, and follows an entry that is renamed', async () => {
    /**
     * Conversations used to find their entry by its title. Two entries called
     * "Monday" were mixed up, and renaming one lost its conversation. They now
     * go by the entry's id, which never changes.
     *
     * Input: two entries titled "Monday"; open a conversation for each; rename
     * the second, which also renames its file.
     * Expected: two conversations, each with its own entry's text, and the
     * renamed entry still finds its own.
     */
    await openJournal(
      makeEntry('a', 'Monday', 'About work.', 'monday.md'),
      makeEntry('b', 'Monday', 'About Dad.', 'monday-again.md'),
    )
    const forA = await chat().openConversationForEntry(entry('a'))
    expect(chat().activeSession!.entryContext!.content).toBe('About work.')
    const forB = await chat().openConversationForEntry(entry('b'))
    expect(chat().activeSession!.entryContext!.content).toBe('About Dad.')
    expect(forB.id).not.toBe(forA.id)

    await journal().updateEntry('b', { title: 'A visit from Dad' })
    expect(conversationForEntry(chat().sessions, 'b')!.id).toBe(forB.id)
    expect(await chat().openConversationForEntry(entry('b'))).toEqual({ id: forB.id, created: false })
    expect(chat().activeSession!.entryContext!.title).toBe('A visit from Dad')
  })

  it('tells the companion what the entry says now, not what it said before', async () => {
    /**
     * A conversation keeps a copy of its entry. If the writer edits the entry
     * and carries on, the companion must not answer the old version.
     *
     * Input: talk about an entry, rewrite it, then send another message.
     * Expected: the second request holds the new text and not the old. A third
     * request with no edit in between has an identical prompt, which is what
     * lets the provider reuse its cached copy and charge less.
     */
    await openJournal(makeEntry('mon', 'Monday', 'I hated every minute.', 'monday.md'))
    renderApp()
    await press('Talk about mon')
    await screen.findByText('I am listening.')
    await act(async () => { await journal().updateEntry('mon', { content: 'It was not so bad.' }) })

    await say('I changed my mind.')
    await waitFor(() => expect(streamChatResponse).toHaveBeenCalledTimes(2))
    const edited = lastPrompt()
    expect(edited).toContain('It was not so bad.')
    expect(edited).not.toContain('I hated every minute.')

    await say('Go on.')
    await waitFor(() => expect(streamChatResponse).toHaveBeenCalledTimes(3))
    expect(lastPrompt()).toBe(edited)
  })

  it('forgets the text of an entry when the entry is deleted', async () => {
    /**
     * A conversation holds a copy of its entry, so the companion can talk about
     * it. Someone who deletes an entry from their journal expects its words to
     * be gone, not to live on in a copy they were never told about. The
     * conversation itself stays, with its messages, until it is deleted too.
     *
     * Input: conversations about two entries. Delete the first while the
     * companion is open. Then delete the second straight after a restart,
     * before the companion has loaded its list. Then send a message.
     * Expected: neither text is in the saved file, in the app's own storage, or
     * in what is sent to the provider. Both conversations are still listed.
     */
    await openJournal(
      makeEntry('mon', 'Monday', 'Something I regret writing.', 'monday.md'),
      makeEntry('tue', 'Tuesday', 'Another private thing.', 'tuesday.md'),
      makeEntry('wed', 'Wednesday', 'Still here.', 'wednesday.md'),
    )
    const stored = () => JSON.stringify([...idb.values()]) + [...disk.values()].join()
    const { id: aboutTue } = await chat().openConversationForEntry(entry('tue'))
    const { id: aboutMon } = await chat().openConversationForEntry(entry('mon'))
    await flushChatSave()
    expect(stored()).toContain('Something I regret writing.')

    await journal().deleteEntry('mon')
    await waitFor(() => expect(stored()).not.toContain('Something I regret writing.'))
    expect(chat().activeSession).toMatchObject({ id: aboutMon, entryId: 'mon', entryContext: null })

    useChatStore.setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false })
    await journal().deleteEntry('tue')
    await waitFor(() => expect(stored()).not.toContain('Another private thing.'))
    expect(chat().sessions.map((s) => s.id).sort()).toEqual([aboutMon, aboutTue].sort())

    renderApp(`/chat/${aboutMon}`)
    await say('What was I saying?')
    await waitFor(() => expect(streamChatResponse).toHaveBeenCalledTimes(1))
    expect(lastPrompt()).not.toContain('Current Session Focus')
    expect(lastPrompt()).not.toContain('Something I regret writing.')
  })

  it('finds its conversation again when a deleted entry is put back', async () => {
    /**
     * Entries are plain files, so a writer can restore one from the Trash or a
     * backup. nopy recognises it by the id inside the file.
     *
     * Input: talk about an entry, delete it, put its file back, open the journal.
     * Expected: talking about the entry opens the earlier conversation, and the
     * companion has the text again.
     */
    const monday = makeEntry('mon', 'Monday', 'Back from the Trash.', 'monday.md')
    await openJournal(monday, makeEntry('tue', 'Tuesday', 'Still here.', 'tuesday.md'))
    const { id } = await chat().openConversationForEntry(entry('mon'))
    await journal().deleteEntry('mon')

    await openJournal(monday)
    expect(await chat().openConversationForEntry(entry('mon'))).toEqual({ id, created: false })
    expect(chat().activeSession!.entryContext).toMatchObject({ title: 'Monday', content: 'Back from the Trash.' })
  })

  it('waits for a provider, then starts the conversation once', async () => {
    /**
     * The companion needs a provider, such as an Anthropic key. Without one the
     * request used to be forgotten. The entry is now remembered until the
     * writer has set one up and comes back, however they get there.
     *
     * Input: no key; talk about an entry; leave; add a key; open the companion
     * directly; leave and open it again.
     * Expected: nothing is made or sent before the key exists, and one
     * conversation with one message afterwards.
     */
    useSettingsStore.setState({ apiKey: '' })
    await openJournal(makeEntry('mon', 'Monday', 'Worth talking about.', 'monday.md'))
    renderApp()
    await press('Talk about mon')
    await waitFor(() => expect(usePendingEntryStore.getState().pendingEntryId).toBe('mon'))
    expect(chat().sessions).toHaveLength(0)

    cleanup()
    useSettingsStore.setState({ apiKey: 'made-up' })
    renderApp('/chat')
    await screen.findByText('I am listening.')
    cleanup()
    renderApp('/chat')
    await screen.findByText('About “Monday”') // in the list of conversations
    expect(streamChatResponse).toHaveBeenCalledTimes(1)
    expect(lastPrompt()).toContain('Worth talking about.')
    expect(chat().sessions).toHaveLength(1)
  })
})

describe('Conversations saved by v0.11', () => {
  const entries = [
    makeEntry('mon', 'Monday', 'x', 'monday.md'),
    makeEntry('dad', 'Dad', 'x', 'renamed-in-finder.md'),
    makeEntry('t1', 'Tired', 'x', 'tired.md'),
    makeEntry('t2', 'Tired', 'x', 'tired-2.md'),
  ]

  it('are matched to their entries when the journal opens, and nothing in the file is lost', async () => {
    /**
     * v0.11 saved only the entry's file name. On first opening the journal each
     * conversation is matched by that name, or by the title quoted in its first
     * message if the file has been renamed. Two entries titled "Tired" cannot
     * be told apart by title, so that conversation is left unmatched: a wrong
     * guess would show one entry's conversation under another.
     *
     * Matching saves the file, so everything else in it must survive, down to
     * a line nopy cannot read, which may still be recoverable by hand.
     *
     * Input: a v0.11 file with five conversations and one broken line.
     * Expected: the links below, the same messages, and the broken line kept.
     */
    const broken = '{"id":"half-written","messages":[{"content":"Something I sa'
    const before = [
      v011Line('by-file', 'monday.md', 'An old title'),
      v011Line('by-title', 'dad.md', 'Dad'),
      v011Line('ambiguous', 'gone.md', 'Tired'),
      v011Line('entry-deleted', 'long-gone.md', 'Long gone'),
      v011Line('no-entry', null, 'nothing in particular'),
    ]
    disk.set(CHAT_FILE, [before[0], broken, ...before.slice(1)].join('\n') + '\n')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await openJournal(...entries)

    const links = { 'by-file': 'mon', 'by-title': 'dad', ambiguous: null, 'entry-deleted': null, 'no-entry': null }
    expect(Object.fromEntries(chat().sessions.map((s) => [s.id, s.entryId]))).toEqual(links)

    // Reopening saves first, then reads the file back.
    await switchJournal(JOURNAL)
    expect(Object.fromEntries(chat().sessions.map((s) => [s.id, s.entryId]))).toEqual(links)
    const after = savedConversations()
    expect(after).toContain(broken)
    for (const line of before) {
      const old = JSON.parse(line) as ChatSession
      const saved = after.filter((l) => l !== broken).map((l) => JSON.parse(l) as ChatSession).find((s) => s.id === old.id)
      expect(saved).toEqual({ ...old, entryId: links[old.id as keyof typeof links] })
    }
  })

  it('wait for the entries when the conversation list loads first', async () => {
    /**
     * Going straight to the companion can load the conversations before the
     * journal. "No match" is recorded for good, so deciding it against a
     * journal that has not loaded would cut every older conversation off from
     * its entry.
     *
     * Input: load the list with no entries loaded, then load the entries.
     * Expected: the link is undecided (undefined) at first, then found.
     */
    const old = JSON.parse(v011Line('s1', 'monday.md', 'Monday')) as ChatSession
    idb.set('chat:session:s1', old)
    idb.set('chat:meta', [{ id: 's1', title: old.title, summary: null, createdAt: old.createdAt, updatedAt: old.updatedAt, status: 'active', messageCount: 2 }])
    idb.set('nopy-entries', entries)

    await chat().loadSessionList()
    expect(linkOf('s1')).toBeUndefined()
    await journal().loadEntries()
    await waitFor(() => expect(linkOf('s1')).toBe('mon'))
    expect((idb.get('chat:session:s1') as ChatSession).messages).toEqual(old.messages)
  })
})

describe('Keeping conversations when the journal changes', () => {
  it('saves everything to the journal being left, and carries nothing into the next', async () => {
    /**
     * Conversations are saved a moment after each change, and opening another
     * journal clears the cache they are read from. A save caught in the middle
     * would write a shorter file over the old journal. And a companion page
     * open at the time asks for the list again part-way through, which must not
     * put the old journal's conversations into the new one.
     *
     * Input: two conversations, one only just made; open another journal while
     * the companion page is showing.
     * Expected: both are in the old journal's file, none in the new journal.
     */
    await openJournal(makeEntry('mon', 'Monday', 'x', 'monday.md'), makeEntry('tue', 'Tuesday', 'x', 'tuesday.md'))
    renderApp('/chat')
    await act(async () => {
      await chat().openConversationForEntry(entry('mon'))
      await chat().openConversationForEntry(entry('tue'))
      await switchJournal('/journals/travel')
    })
    expect(savedConversations()).toHaveLength(2)
    expect(chat().sessions).toEqual([])
    expect(disk.has('/journals/travel/chat.ndjson')).toBe(false)
  })
})

describe('The box that starts a conversation', () => {
  it('uses an empty conversation again, and never one about an entry', async () => {
    /**
     * Each new conversation used to be saved before anything was said in it,
     * so a journal can hold an empty one. Starting another beside it would
     * only add to them. An empty conversation about an entry is a different
     * thing: words about something else do not belong in it.
     *
     * Input: an empty conversation about an entry and an empty one about
     * nothing; write in the box and press Enter; go back and do it again.
     * Expected: the first words are in the empty one about nothing. The second
     * time there is none left, so there is one conversation more.
     */
    await openJournal(makeEntry('mon', 'Monday', 'x', 'monday.md'))
    const { id: aboutMonday } = await chat().openConversationForEntry(entry('mon'))
    const empty = await chat().startConversation()
    renderApp('/chat')
    await say('Something else.')
    await screen.findByText('Something else.')
    expect(chat().activeSessionId).toBe(empty)
    expect(chat().sessions).toHaveLength(2)

    await press('Companion')
    await say('And another thing.')
    await screen.findByText('And another thing.')
    expect(chat().sessions).toHaveLength(3)
    expect((await chat().getSession(aboutMonday))!.messages).toEqual([])
  })

  it('begins an empty conversation when its first words are said, not when it was made', async () => {
    /**
     * Under its title a conversation says when it began. One that lay empty
     * for weeks and is used again today began today. Saying "On 16 November"
     * above words somebody has just written would be wrong.
     *
     * Input: an empty conversation made on 16 November 2025; write in the box
     * and press Enter.
     * Expected: that conversation is used, and it began just now.
     */
    await openJournal()
    const empty = await chat().startConversation()
    const old = { ...(await chat().getSession(empty))!, createdAt: '2025-11-16T10:00:00.000Z' }
    idb.set(`chat:session:${empty}`, old)
    useChatStore.setState({ activeSession: null, activeSessionId: null })
    renderApp('/chat')
    const before = new Date().toISOString()
    await say('Something else.')
    await waitFor(() => expect(chat().activeSession?.messages).toHaveLength(2))
    expect(chat().activeSessionId).toBe(empty)
    expect(chat().activeSession!.createdAt >= before).toBe(true)
    expect(screen.queryByText(/16 November/)).toBeNull()
  })
})
