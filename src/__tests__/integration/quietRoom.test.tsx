import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'

/** In-memory stand-in for IndexedDB, which jsdom does not have. */
const { idb, sent, streamChatResponse } = vi.hoisted(() => {
  /** One request to the companion, which the test answers. */
  interface Sent { messages: { role: string; content: string }[]; reply: (words: string) => Promise<void>; fail: (error: Error) => void }
  const sent: Sent[] = []
  return {
    idb: new Map<unknown, unknown>(),
    sent,
    streamChatResponse: vi.fn(async (...args: unknown[]) => {
      sent.push({
        messages: args[3] as Sent['messages'],
        reply: async (words) => { (args[5] as (text: string) => void)(words); await (args[6] as (text: string) => Promise<void>)(words) },
        fail: args[7] as (error: Error) => void,
      })
    }),
  }
})
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (k: unknown) => idb.get(k)),
  set: vi.fn(async (k: unknown, v: unknown) => { idb.set(k, v) }),
  del: vi.fn(async (k: unknown) => { idb.delete(k) }),
}))
/** The provider. Nothing leaves the computer in a test. */
vi.mock('../../services/anthropic', () => ({
  streamChatResponse,
  sendMessage: vi.fn(async () => 'The second bridge'),
  sendMessageStreaming: vi.fn(),
  fetchModels: vi.fn(async () => []),
  getClient: vi.fn(),
}))

import App from '../../App'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ChatSession } from '../../types/chat'
import { makeEntry } from '../fixtures/insight'

const NOW = new Date(2026, 11, 23, 15, 0)
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()
const OPENING = 'Let\'s talk about "The review"'

function conversation(id: string, title: string, said: string[], extra: Partial<ChatSession> = {}): ChatSession {
  return {
    id, title, summary: null, status: 'active', entryId: null, entryContext: null, entryContextRef: null,
    createdAt: at(23, 14), updatedAt: at(23, 14),
    messages: said.map((content, i) => ({
      id: `${id}-${i}`, role: i % 2 ? 'assistant' as const : 'user' as const, content, timestamp: at(23, 14, i),
    })),
    ...extra,
  }
}

/** Start nopy at an address, with these conversations saved. */
async function openAt(path: string, ...conversations: ChatSession[]) {
  conversations.forEach((c) => idb.set(`chat:session:${c.id}`, c))
  useChatStore.setState({
    sessions: conversations.map(({ messages, ...c }) => ({ ...c, messageCount: messages.length })),
    activeSession: null, activeSessionId: null, loaded: true,
  })
  window.history.replaceState(null, '', path)
  render(<App />)
  if (path.startsWith('/chat/')) await screen.findByRole('textbox', { name: 'Your message' })
}
const press = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name })
  await act(async () => { fireEvent.click(button) })
}
const choose = async (title: string, what: 'Rename' | 'Delete') => {
  await press(`Options for ${title}`)
  await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: what })) })
}
const page = () => screen.getByRole('main')

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  idb.clear()
  sent.length = 0
  useSettingsStore.setState({ privateMode: false, journalPath: '', provider: 'anthropic', apiKey: 'made-up', sidebarCollapsed: false, showTokenUsage: false })
  useNavigationStore.setState({ entries: [], index: -1 })
  useNotificationStore.getState().clear()
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  useModelCatalogStore.setState({ loaded: true })
  useJournalStore.setState({ entries: [makeEntry({ id: 'review', title: 'The review', content: 'It went badly.', createdAt: at(22, 9) })], loaded: true, lastError: null })
})
afterEach(async () => {
  cleanup()
  await useChatStore.getState().clear()
  useNotificationStore.getState().clear()
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('A conversation has the window to itself', () => {
  it.each([false, true])('without the sidebar, which comes back as it was (folded: %s)', async (folded) => {
    /**
     * People say things here that they may not have said to anyone. The page
     * keeps only the words and one way out, for the eyes, the keyboard and
     * screen readers alike. The sidebar comes back the way the writer keeps
     * it, because being hidden for a while is not a choice they made.
     *
     * Input: the companion's page, with the sidebar open or folded; open a
     * conversation; then the way back.
     * Expected: in the conversation there is no list of pages and no settings,
     * one button back, and the cursor in the message box. Afterwards the
     * sidebar is as before.
     */
    useSettingsStore.setState({ sidebarCollapsed: folded })
    await openAt('/chat', conversation('work', 'Work', ['I am tired.', 'Since when?']))
    const toggle = folded ? 'Expand sidebar' : 'Collapse sidebar'
    expect(screen.getByRole('button', { name: toggle })).toBeInTheDocument()

    await press(/^Work/)
    expect(await screen.findByRole('textbox', { name: 'Your message' })).toHaveFocus()
    expect(screen.queryAllByRole('navigation')).toEqual([])
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.queryByRole('button', { name: toggle })).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Back to/ })).toHaveLength(1)

    await press('Back to Conversations')
    expect(await screen.findByRole('button', { name: toggle })).toBeInTheDocument()
    expect(useSettingsStore.getState().sidebarCollapsed).toBe(folded)
  })

  it('announces an error once, whatever page it finds the writer on', async () => {
    /**
     * Screen readers read out what is added to a "live region". nopy's stands
     * in the sidebar's box. Taking the box away in a conversation would
     * silence every error there, and putting it back would read old errors
     * aloud again. So the region has to be the same element all along.
     *
     * Input: an error on the companion's page; open a conversation; a second
     * error; go back.
     * Expected: the same region throughout, and each error added to it once.
     * In the conversation the page keeps room for them.
     */
    await openAt('/chat', conversation('work', 'Work', ['I am tired.', 'Since when?']))
    const region = screen.getByRole('alert')
    const added: string[] = []
    const observer = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) addedNodes.forEach((n) => added.push(n.textContent ?? ''))
    })
    observer.observe(region, { childList: true, subtree: true })
    const fail = (title: string) => act(async () => { useNotificationStore.getState().push({ kind: 'error', title, message: 'Try later.' }) })

    await fail('First error')
    await press(/^Work/)
    await screen.findByRole('textbox', { name: 'Your message' })
    expect(document.documentElement.style.getPropertyValue('--notice-space')).not.toBe('')
    await fail('Second error')
    await press('Back to Conversations')
    await screen.findByRole('heading', { name: 'Conversations' })
    observer.disconnect()

    expect(screen.getByRole('alert')).toBe(region)
    expect(added.map((t) => t.match(/\w+ error/)?.[0])).toEqual(['First error', 'Second error'])
  })
})

describe('A conversation about an entry', () => {
  it('says so in one line, and sends the opening message without showing it', async () => {
    /**
     * "Talk it through" sends "Let's talk about ..." for the writer. They did
     * not write it, and the line under the title already says it, so it is
     * left off the page. The companion must still get it, exactly as before.
     *
     * Input: on an entry, press Talk it through; the reply arrives.
     * Expected: before the reply, the request holds the message and the page
     * does not. The page has a link to the entry. Afterwards the generated
     * name is the title, the menu counts both messages, and the way back leads
     * to the entry, with focus on its page and not on a button that is gone.
     */
    await openAt('/journal/review')
    await press(/Talk it through/)
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].messages).toEqual([{ role: 'user', content: OPENING }])
    expect(page()).not.toHaveTextContent('Let\'s talk about')
    expect(page()).toHaveTextContent('This afternoon, about “The review”')
    expect(screen.getByRole('link', { name: '“The review”' })).toHaveAttribute('href', '/journal/review')
    expect(screen.getByRole('heading', { name: 'New conversation' })).toBeInTheDocument()

    await act(async () => { await sent[0].reply('What went badly?') })
    expect(await screen.findByRole('heading', { level: 1, name: 'The second bridge' })).toBeInTheDocument()
    expect(page()).not.toHaveTextContent('Let\'s talk about')
    await press('Options for The second bridge')
    expect(screen.getByRole('dialog')).toHaveTextContent('2 messages')
    await press('Back to Entry')
    await waitFor(() => expect(window.location.pathname).toBe('/journal/review'))
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
  })

  it('makes sense when the first reply fails, and tries again once', async () => {
    /**
     * With the opening message off the page, "This message got no reply" would
     * point at nothing. The words must stand alone. The list on the
     * companion's page must not quote the hidden message as the writer's own.
     *
     * Input: Talk it through; the reply fails; go to the companion's page;
     * open the conversation; Try again.
     * Expected: the page says that the companion didn't answer, and why. The
     * list has the name and what it is about. The second request is the same as the
     * first, with one opening message.
     */
    await openAt('/journal/review')
    await press(/Talk it through/)
    await waitFor(() => expect(sent).toHaveLength(1))
    await act(async () => { sent[0].fail(new Error('The line went dead.')) })
    expect(await screen.findByText('The companion didn’t answer.')).toBeInTheDocument()
    expect(page()).toHaveTextContent('The line went dead.')
    expect(page()).not.toHaveTextContent('Let\'s talk about')

    await press('Back to Entry')
    const [companion] = await screen.findAllByRole('link', { name: 'Companion' })
    await act(async () => { fireEvent.click(companion) })
    const row = await screen.findByRole('button', { name: /^New conversation 3:00 pm/ })
    expect(row).toHaveTextContent('About “The review”')
    expect(row).not.toHaveTextContent('You:')

    await press(/^New conversation 3:00 pm/)
    await press('Try again')
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1].messages).toEqual([{ role: 'user', content: OPENING }])
  })

  it('names an entry that is gone without a link, and shows the same words when the writer typed them', async () => {
    /**
     * The entry can be deleted, or an older conversation can be about one that
     * nopy could not find: then there is nothing to open. And someone can type
     * "Let's talk about ..." themselves. Those are their own words and must
     * never disappear.
     *
     * Input: three conversations that begin with the same message: about a
     * deleted entry; an older one with only a file name; about no entry.
     * Expected: the line of each, no link in it, and the message on the page
     * only in the last one.
     */
    const cases: [Partial<ChatSession>, string, boolean][] = [
      [{ entryId: 'gone' }, 'This afternoon, about an entry that was deleted', false],
      [{ entryContextRef: 'review-old.md' }, 'This afternoon, about “The review”', false],
      [{}, 'This afternoon', true],
    ]
    for (const [extra, line, shown] of cases) {
      await openAt('/chat/a', conversation('a', 'Work', [OPENING, 'Go on.'], extra))
      expect(screen.getByRole('heading', { level: 1, name: 'Work' }).nextElementSibling!.textContent).toBe(line)
      expect(screen.queryByRole('link', { name: '“The review”' })).toBeNull()
      expect(screen.queryByText(OPENING) !== null).toBe(shown)
      cleanup()
    }
  })
})

describe('Times', () => {
  it('show for the message pointed at and no other, and can always be read by a screen reader', async () => {
    /**
     * A time under every message makes a conversation look like a log. It is
     * there for the moment someone wonders. One place decides which time
     * shows, so two never can, even when the page is not told that the pointer
     * left. A finger leaves the screen at once, so a tap counts until the next.
     *
     * Input: a conversation from yesterday and today; point at the first
     * message, then at the second; tap the third.
     * Expected: one time at a time, with the day when it was not today. All
     * three are in the page throughout.
     */
    const talk = conversation('work', 'Work', ['I am tired.', 'Since when?', 'The move.'])
    talk.messages[0].timestamp = at(22, 15, 42)
    await openAt('/chat/work', talk)
    const all = ['Yesterday, 3:42 pm', '2:01 pm', '2:02 pm']
    const showing = () => all.filter((time) => screen.getByText(time).style.opacity === '1')
    const message = (words: string) => screen.getByText(words).closest('.message')!
    expect(showing()).toEqual([])

    fireEvent.pointerEnter(message('I am tired.'))
    expect(showing()).toEqual(['Yesterday, 3:42 pm'])
    fireEvent.pointerEnter(message('Since when?'))
    expect(showing()).toEqual(['2:01 pm'])
    fireEvent.pointerLeave(message('Since when?'))
    expect(showing()).toEqual([])

    fireEvent.pointerUp(message('The move.'), { pointerType: 'touch' })
    fireEvent.pointerLeave(message('The move.'), { pointerType: 'touch' })
    expect(showing()).toEqual(['2:02 pm'])
  })
})

describe('The menu of a conversation, on its own page', () => {
  it('renames it in its place, and deletes it for good', async () => {
    /**
     * The name is the title of the page, so that is where it is changed. After
     * deleting there is nothing to come back to: the writer is on the
     * companion's page, and no arrow leads to the conversation.
     *
     * Input: from the companion's page open a conversation; rename it with
     * Enter; rename again and press Escape; delete it.
     * Expected: the new name is the title, Escape changes nothing, and focus is
     * in the message box after both. Then the companion's page, with neither
     * the conversation nor an arrow.
     */
    await openAt('/chat', conversation('work', 'Work', ['I am tired.', 'Since when?']))
    await press(/^Work/)
    const box = await screen.findByRole('textbox', { name: 'Your message' })
    const title = () => screen.getByRole('heading', { level: 1 })

    await choose('Work', 'Rename')
    const field = within(title()).getByRole('textbox', { name: 'Conversation title' })
    expect(field).toHaveFocus()
    fireEvent.change(field, { target: { value: 'Tired' } })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    expect(title()).toHaveTextContent('Tired')
    expect(box).toHaveFocus()

    await choose('Tired', 'Rename')
    const again = within(title()).getByRole('textbox')
    fireEvent.change(again, { target: { value: 'Oops' } })
    await act(async () => { fireEvent.keyDown(again, { key: 'Escape' }) })
    expect(title()).toHaveTextContent('Tired')
    expect(box).toHaveFocus()

    await choose('Tired', 'Delete')
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })) })
    await screen.findByRole('heading', { name: 'Conversations' })
    expect(window.location.pathname).toBe('/chat')
    expect(screen.queryByText('Tired')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()
  })
})
