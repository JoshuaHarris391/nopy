import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'

/**
 * A pretend computer: `disk` is the journal folder and `idb` is the browser
 * database nopy uses as a cache. `answer.name` is what the AI model says when
 * nopy asks it for a conversation's name.
 */
const { disk, idb, answer } = vi.hoisted(() => ({
  disk: new Map<string, string>(), idb: new Map<unknown, unknown>(), answer: { name: '' },
}))
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (k: unknown) => idb.get(k)),
  set: vi.fn(async (k: unknown, v: unknown) => { idb.set(k, v) }),
  del: vi.fn(async (k: unknown) => { idb.delete(k) }),
}))
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(async (p: string) => disk.has(p) || [...disk.keys()].some((k) => k.startsWith(`${p}/`))),
  readTextFile: vi.fn(async (p: string) => disk.get(p) ?? Promise.reject(new Error(`ENOENT: ${p}`))),
  writeTextFile: vi.fn(async (p: string, text: string) => { disk.set(p, text) }),
  mkdir: vi.fn(async () => {}),
  remove: vi.fn(async (p: string) => { disk.delete(p) }),
  readDir: vi.fn(async (dir: string) => [...disk.keys()].filter((k) => k.startsWith(`${dir}/`)).map((k) => ({ name: k.slice(dir.length + 1) }))),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => {}) }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ onCloseRequested: async () => () => {} }) }))
vi.mock('../../services/llm', async (original) => ({
  ...(await original<typeof import('../../services/llm')>()),
  sendMessage: vi.fn(async () => answer.name),
  streamChatResponse: vi.fn(async (...args: unknown[]) => {
    const [onText, onDone] = args.slice(5) as ((text: string) => void)[]
    onText('Tell me more.')
    onDone('Tell me more.')
  }),
}))

import { get, set } from 'idb-keyval'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { useChatSend } from '../../components/chat/useChatSend'
import { sendMessage, type LlmConfig } from '../../services/llm'
import { savePending } from '../../services/pendingSaves'
import { switchJournal } from '../../services/journalSwitch'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { conversationTitle } from '../../utils/conversationTitle'
import type { ChatSession } from '../../types/chat'

const JOURNAL = '/journals/everyday'
const FILE = `${JOURNAL}/chat.ndjson`
const chat = () => useChatStore.getState()

/** A saved conversation, in which the writer said these things and each got an answer. */
function conversation(id: string, title: string, day: string, said: string[]): ChatSession {
  const at = `2026-12-${day}T09:00:00.000Z`
  return {
    id, title, summary: null, status: 'active', entryId: null, entryContextRef: null, createdAt: at, updatedAt: at,
    messages: said.flatMap((content, i) => [
      { id: `${id}-${i}-q`, role: 'user' as const, content, timestamp: at },
      { id: `${id}-${i}-a`, role: 'assistant' as const, content: 'Tell me more.', timestamp: at },
    ]),
  }
}
const toFile = (...all: ChatSession[]) => all.map((c) => JSON.stringify(c)).join('\n') + '\n'
/** The conversations as the journal folder holds them once everything is saved. */
async function onDisk(): Promise<ChatSession[]> {
  await savePending()
  return disk.get(FILE)!.trim().split('\n').map((line) => JSON.parse(line) as ChatSession)
}
/** nopy closes and opens again: what was in memory is gone, what was saved is not. */
function reopen() {
  useChatStore.setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false })
  return chat().loadSessionList()
}

/** Say something in a new conversation, and return the name the conversation then has. */
async function nameAfterSaying(message: string, modelAnswers: string): Promise<string> {
  answer.name = modelAnswers
  const id = await chat().createSession()
  const { result } = renderHook(() => useChatSend({
    llmConfig: { provider: 'anthropic' } as LlmConfig, ready: true, localModels: [], snapToBottom: () => {},
  }))
  await act(async () => { await result.current.handleSend(id, message) })
  return chat().sessions.find((s) => s.id === id)!.title
}

beforeEach(async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  useSettingsStore.setState({ journalPath: '', privateMode: false })
  await chat().clear()
  await useJournalStore.getState().clear()
  disk.clear()
  idb.clear()
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  useJournalStore.setState({ entries: [], loaded: true })
})
afterEach(async () => {
  await savePending()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('The name a model gives a conversation', () => {
  it('is saved without the wrapping some models put around it', async () => {
    /**
     * After the first reply nopy asks a model for a short name and saves the
     * answer. Models often dress it: in a tag, in quotes, as a heading, or
     * after the word "Title". The list used to show all of that. Quotes and
     * signs inside a name belong to it, and must stay.
     *
     * Input: what the model answers, on the left.
     * Expected: the name that is saved, on the right.
     */
    const answers = [
      ['<title>The long way home</title>', 'The long way home'],
      ['<title>\nThe long way home\n</title>', 'The long way home'],
      ['\n## **Title:** “The long way home”\n\nI chose this because...', 'The long way home'],
      ['<title>2026-12-23 — The long way home</title>', 'The long way home'],
      ['The "good" day', 'The "good" day'],
      ['Me < him', 'Me < him'],
      ['2 > 1', '2 > 1'],
    ]
    for (const [said, name] of answers) expect(await nameAfterSaying('I walked home tonight.', said)).toBe(name)
  })

  it('gives way to the writer’s own words when there is nothing in it', async () => {
    /**
     * A model can answer with an opening tag and stop. There is no name in
     * that, but the writer has said something, and their first words are how
     * they would recognise the conversation.
     *
     * Input: a first message of 62 characters; the model answers "<title>".
     * Expected: the start of that message, ending on a whole word, and "…".
     */
    expect(await nameAfterSaying('I walked home tonight instead of taking the bus, and it rained.', '<title>'))
      .toBe('I walked home tonight instead of taking…')
  })
})

describe('Opening a journal that has a conversation without a real name', () => {
  it('names it once, and leaves everything else about it alone', async () => {
    /**
     * Until December 2026 nopy saved whatever the model answered, so a journal
     * can hold a conversation called "<title>". Opening the journal puts that
     * right without asking a model. The writer did nothing, so the
     * conversation must not look newer or move in the list.
     *
     * nopy writes the first message of a conversation about an entry, so those
     * are not the writer's words. The entry's name is used if there is nothing
     * else, and its date when that name is only the name of its file.
     *
     * Input: four conversations. One has a healthy name. Three are called
     * "<title>": one where the writer said more after nopy's opening message,
     * and two where they did not, about entries called "Monday" and "2026-12-23".
     * Expected: real names; the same order, dates and messages; the same in
     * the file. Opening it again, or a journal with healthy names, writes nothing.
     */
    const before = [
      conversation('a', 'A hard day', '04', ['Work was hard.']),
      conversation('b', '<title>', '09', ['Let\'s talk about "Monday"', 'The review went badly']),
      conversation('c', '<title></title>', '02', ['Let\'s talk about "Monday"']),
      conversation('d', '2026-12-23 — <title>', '01', ['Let\'s talk about "2026-12-23"']),
    ]
    disk.set(FILE, toFile(...before))
    vi.mocked(sendMessage).mockClear()
    await switchJournal(JOURNAL)

    const names = ['A hard day', 'The review went badly', 'Monday', 'Wednesday 23 December 2026']
    const line = ({ id, updatedAt, createdAt }: { id: string; updatedAt: string; createdAt: string }) => ({ id, updatedAt, createdAt })
    expect(chat().sessions.map((s) => s.title)).toEqual(names)
    expect(chat().sessions.map(line)).toEqual(before.map(line))
    const saved = await onDisk()
    expect(saved.map((s) => s.title)).toEqual(names)
    expect(saved.map(line)).toEqual(before.map(line))
    expect(saved.map((s) => s.messages)).toEqual(before.map((s) => s.messages))
    expect(sendMessage).not.toHaveBeenCalled()

    vi.mocked(set).mockClear()
    vi.mocked(writeTextFile).mockClear()
    await reopen()
    await savePending()
    expect(chat().sessions.map((s) => s.title)).toEqual(names)
    expect(set).not.toHaveBeenCalled()
    expect(writeTextFile).not.toHaveBeenCalled()
  })

  it('does nothing in the journal that is opened next', async () => {
    /**
     * Someone can open one journal and at once choose another. The names being
     * put right belong to the first one, and writing them after the change
     * would put its conversations in the second journal's file.
     *
     * Input: open a journal holding "<title>"; while that conversation is
     * still being read, change to a journal without conversations.
     * Expected: the second journal has no conversations, and no file of them.
     */
    disk.set(FILE, toFile(conversation('b', '<title>', '09', ['The review went badly'])))
    useSettingsStore.setState({ journalPath: JOURNAL })
    disk.set('/journals/other/note.md', 'An entry.')
    let release = () => {}
    const held = new Promise<void>((resolve) => { release = resolve })
    vi.mocked(get).mockImplementation(async (key) => {
      const value = idb.get(key)
      if (key === 'chat:session:b') await held
      return value
    })
    const first = chat().loadSessionList()
    await vi.waitFor(() => expect(get).toHaveBeenCalledWith('chat:session:b'))
    await switchJournal('/journals/other')
    release()
    await first
    vi.mocked(get).mockImplementation(async (key) => idb.get(key))
    await savePending()
    expect(chat().sessions).toEqual([])
    expect([...idb.keys()].filter((k) => String(k).startsWith('chat:'))).toEqual([])
    expect(disk.has('/journals/other/chat.ndjson')).toBe(false)
  })
})

describe('A name the writer typed', () => {
  it('stays exactly as typed, even when it looks like a tag', async () => {
    /**
     * People name things "<3" or "<sigh>". The second has the shape of the
     * tags that are taken out of a model's answer, so nopy remembers who
     * chose a name and never replaces the writer's.
     *
     * Input: call two conversations "<3" and "<sigh>"; close nopy, open it
     * again, and then open the journal from its files alone.
     * Expected: both names are saved and shown as they were typed.
     */
    disk.set(FILE, toFile(conversation('a', 'One', '04', ['Hello']), conversation('b', 'Two', '03', ['Hello again'])))
    await switchJournal(JOURNAL)
    await chat().updateSessionTitle('a', '<3')
    await chat().updateSessionTitle('b', '<sigh>')
    await reopen()
    expect((await onDisk()).map((s) => s.title)).toEqual(['<3', '<sigh>'])

    await switchJournal(JOURNAL)
    expect(chat().sessions.map((s) => s.title)).toEqual(['<3', '<sigh>'])
    expect(chat().sessions.map((s) => conversationTitle(s.title))).toEqual(['<3', '<sigh>'])
  })
})

describe('A saved name on screen', () => {
  it('is shown without tags, and otherwise as it is', () => {
    /**
     * A name with words and tags in it is not rewritten in the journal, so the
     * tags are left out where it is shown, as a leading date is. Other uses of
     * "<" and ">" are the writer's.
     *
     * Input: saved names, on the left. Expected: what is shown, on the right.
     */
    const names = [
      ['<title>The long way home</title>', 'The long way home'],
      ['2026-12-15 — <title>The review</title>', 'The review'],
      ['Me < him', 'Me < him'],
      ['2 > 1', '2 > 1'],
      ['I <3 you > me', 'I <3 you > me'],
    ]
    for (const [saved, shown] of names) expect(conversationTitle(saved)).toBe(shown)
  })
})
