import { StrictMode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, act, cleanup } from '@testing-library/react'
import { BrowserRouter, Routes, Route, Link, Outlet } from 'react-router-dom'

/** In-memory stand-in for IndexedDB, which jsdom does not have. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => { idbStore.set(key, value) }),
  del: vi.fn(async (key: unknown) => { idbStore.delete(key) }),
}))

/** The AI provider. The companion always answers at once; `sendMessage` is what reads an entry for insights. */
const { streamChatResponse, sendMessage } = vi.hoisted(() => ({ streamChatResponse: vi.fn(), sendMessage: vi.fn() }))
vi.mock('../../services/llm', async (importActual) => ({
  ...await importActual<typeof import('../../services/llm')>(),
  streamChatResponse,
  sendMessage,
}))

import { HistoryMirror } from '../../app/HistoryMirror'
import { ChatView } from '../../components/chat/ChatView'
import { EntryEditor } from '../../components/journal/EntryEditor'
import { useChatStore } from '../../stores/chatStore'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalStore } from '../../stores/journalStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { JournalEntry } from '../../types/journal'
import { makeEntry } from '../fixtures/insight'

const WALK = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const RAIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
/** Wednesday 23 December 2026, half past nine in the morning. */
const NOW = new Date(2026, 11, 23, 9, 30)

/** An entry nopy has not read for insights yet. */
const unread = (id: string, title: string, day: number): JournalEntry => makeEntry({
  id, title, content: `${title}, as first written.`, createdAt: new Date(2026, 11, day, 9, 0).toISOString(),
  mood: null, moodSource: null, tags: [], summary: null, indexed: false, insight: null, indexVersion: 0,
})

function Shell() {
  return (
    <>
      <HistoryMirror />
      <nav>
        <Link to="/journal/new">New Entry</Link>
        <Link to={`/journal/${WALK}`}>Open the walk</Link>
        <Link to={`/journal/${RAIN}`}>Open the rain</Link>
      </nav>
      <Outlet />
    </>
  )
}

/** The app's own routes, in StrictMode, which runs every effect twice as it does in development. */
function openAppAt(path: string) {
  window.history.replaceState(null, '', path)
  render(
    <StrictMode>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/journal" element={<h1>Journal page</h1>} />
            <Route path="/journal/new" element={<EntryEditor />} />
            <Route path="/journal/:id" element={<EntryEditor />} />
            <Route path="/chat/:conversationId?" element={<ChatView />} />
            <Route path="/settings" element={<h1>Settings page</h1>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StrictMode>,
  )
}

const body = () => screen.getByRole('textbox', { name: 'Entry body' })
const title = () => screen.getByRole('textbox', { name: 'Entry title' })
/** Types wherever the cursor is, as a keyboard does. */
const type = (text: string) => fireEvent.change(document.activeElement!, { target: { value: text } })
/** A click as a mouse makes it: the press comes first, and closes a panel it falls outside of. */
const click = (target: HTMLElement) => {
  fireEvent.pointerDown(target)
  fireEvent.click(target)
}
const follow = (name: string) => click(screen.getByRole('link', { name }))
const press = (name: string | RegExp) => click(screen.getByRole('button', { name }))
const entries = () => useJournalStore.getState().entries
const entry = (id: string) => entries().find((e) => e.id === id)!
const heading = () => screen.getByRole('heading', { level: 2 }).textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  idbStore.clear()
  sendMessage.mockReset().mockResolvedValue('A title')
  streamChatResponse.mockReset().mockImplementation(async (...args: unknown[]) => {
    ;(args[5] as (text: string) => void)('Go on.')
    ;(args[6] as (text: string) => void)('Go on.')
  })
  useSettingsStore.setState({ journalPath: '/journal', privateMode: false, provider: 'anthropic', apiKey: 'test' })
  useJournalStore.setState({ entries: [unread(WALK, 'The walk', 21), unread(RAIN, 'The rain', 22)], loaded: true, lastError: null })
  useChatStore.setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false })
  useNavigationStore.setState({ entries: [], index: -1 })
})

afterEach(async () => {
  cleanup()
  await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  vi.useRealTimers()
})

describe('The first word', () => {
  it('lands in the body of a new entry without clicking first', async () => {
    /**
     * Someone who presses New Entry has something to say. The page used to
     * open with the cursor nowhere, so the first keys they pressed did nothing.
     *
     * Input: press New Entry; type; press New Entry again; type.
     * Expected: both times the words are in the body of a page called "Today".
     */
    openAppAt('/journal')
    follow('New Entry')
    type('I saw a heron')
    expect(body()).toHaveValue('I saw a heron')
    expect(heading()).toBe('Today')

    follow('New Entry')
    await waitFor(() => expect(body()).toHaveValue(''))
    type('And then another')
    expect(body()).toHaveValue('And then another')
    await waitFor(() => expect(entries().map((e) => e.content)).toContain('I saw a heron'))
  })

  it('does not put the cursor in an entry that was opened to be read', async () => {
    /**
     * An old entry is mostly opened to be read. With the cursor in it, a key
     * pressed by accident would change what was written that day. The page is
     * also reused from one entry to the next, so a cursor left in the last
     * one must not carry over.
     *
     * Input: open an entry from the 22nd, click into its body, then open the
     * one from the 21st.
     * Expected: neither opens with the cursor in it, and the header names the
     * day: "Yesterday", then the date.
     */
    openAppAt(`/journal/${RAIN}`)
    expect(document.activeElement).toBe(document.body)
    expect(heading()).toBe('Yesterday')

    body().focus()
    follow('Open the walk')
    await waitFor(() => expect(title()).toHaveValue('The walk'))
    expect(document.activeElement).toBe(document.body)
    expect(heading()).toBe('21 December 2026')
  })

  it('follows a title when the writer presses Enter', () => {
    /**
     * A title is one line, so Enter in it can only mean "now the entry".
     *
     * Input: a new page; write a title; press Enter; keep typing.
     * Expected: the title keeps its words and the rest is in the body.
     */
    openAppAt('/journal/new')
    title().focus()
    type('The heron')
    fireEvent.keyDown(title(), { key: 'Enter' })
    type('It stood in the shallows')
    expect(title()).toHaveValue('The heron')
    expect(body()).toHaveValue('It stood in the shallows')
  })
})

describe('Talking about an entry', () => {
  it('saves what was just typed, then offers to continue the conversation next time', async () => {
    /**
     * "Talk it through" hands the entry to the companion by its id, so the
     * words must be in the journal first, even those typed a moment ago. An
     * entry has one conversation, and coming back to the entry should make
     * clear that the button returns to it and does not start another.
     *
     * Input: a new page, where there is nothing to talk about yet; type;
     * press the button at once; go Back to the entry.
     * Expected: the button is off, then on. The companion is asked about the
     * full text, once. Back on the entry the button says "Continue the
     * conversation", and pressing it asks for nothing new.
     */
    openAppAt('/journal/new')
    expect(screen.getByRole('button', { name: 'Talk it through' })).toBeDisabled()
    type('I keep saying yes to things')
    press('Talk it through')

    await waitFor(() => expect(streamChatResponse).toHaveBeenCalledTimes(1))
    expect(streamChatResponse.mock.calls[0][2]).toContain('I keep saying yes to things')
    expect(window.location.pathname).toMatch(/^\/chat\/.+/)
    const saved = entries().filter((e) => e.content === 'I keep saying yes to things')
    expect(saved).toHaveLength(1)
    await screen.findByText('Go on.')

    act(() => { window.history.back() })
    await waitFor(() => expect(window.location.pathname).toBe(`/journal/${saved[0].id}`))
    await waitFor(() => expect(body()).toHaveValue('I keep saying yes to things'))
    press('Continue the conversation')
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/chat\/.+/))
    await screen.findByText('Go on.')
    expect(streamChatResponse).toHaveBeenCalledTimes(1)
  })
})

/** The insight requests nopy has sent. Each waits until the test answers or refuses it. */
let requests: { text: string; answer: (reply: string) => void; refuse: (reason: string) => void }[] = []
function holdInsightRequests() {
  requests = []
  sendMessage.mockImplementation((...args: unknown[]) => new Promise<string>((resolve, reject) => {
    const signal = args[5] as AbortSignal
    // As in the real providers, a cancelled request fails with an ordinary error.
    signal.addEventListener('abort', () => reject(new Error('Request was aborted.')))
    requests.push({ text: JSON.stringify(args[3]), answer: resolve, refuse: (reason) => reject(new Error(reason)) })
  }))
}
/** What the model answers when it has read an entry. Its guess at the mood is 8. */
const RECORD = JSON.stringify({
  mood: { value: 8, label: 'good' }, inferredMood: 8, domains: ['work'],
  summary: 'A walk by the river.', safety: { flag: 'none', evidence: null },
})
const openMenu = () => press('Entry details')
const menu = () => screen.queryByRole('dialog', { name: 'Entry details' })
const escape = () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

describe('The entry\'s menu', () => {
  it('says whether insights match the entry, and updates them from the words just typed', async () => {
    /**
     * Insights describe an entry as it read when nopy last looked at it, and
     * they are only updated when the writer asks. The menu is where they can
     * see whether that is due, and ask. The menu can be closed meanwhile, so
     * the page itself has to show that something is being sent.
     *
     * Input: open an entry that insights have not read; type, and without a
     * pause open the menu and press Update; close the menu; the answer comes
     * back; then type once more.
     * Expected: the request holds the new words. The header shows it running
     * with the menu closed, and stops when it is done. The menu says in turn
     * "Not included", "Included" and "Changed", and the mood the insights
     * found shows on the page.
     */
    holdInsightRequests()
    openAppAt(`/journal/${WALK}`)
    body().focus()
    type('The walk, and the heron.')
    openMenu()
    expect(screen.getByText('5 words')).toBeInTheDocument()
    expect(screen.getByText('Not included in insights yet')).toBeInTheDocument()
    press('Update insights for this entry')
    expect(requests).toHaveLength(1)
    expect(requests[0].text).toContain('The walk, and the heron.')

    escape()
    expect(menu()).toBeNull()
    expect(screen.getByText('Updating insights')).toBeInTheDocument()
    requests[0].answer(RECORD)
    await waitFor(() => expect(screen.queryByText('Updating insights')).toBeNull())
    expect(screen.getByRole('radio', { name: '8 of 10, good' })).toBeChecked()

    openMenu()
    expect(screen.getByText('Included in insights')).toBeInTheDocument()
    escape()
    type('The walk, and the heron, and the rain.')
    openMenu()
    expect(screen.getByText('Changed since insights were updated')).toBeInTheDocument()
  })

  it('can stop an update, also after the page has been left, and private mode stops it too', async () => {
    /**
     * An update sends the entry to an AI provider and can take a while on a
     * local model. The writer must always be able to call it back. It keeps
     * going when they look at another page, so its Stop has to be there when
     * they return, and private mode promises that nothing more is sent.
     *
     * Input: update an entry; open another entry, come back, press Stop. Then
     * update again and turn on private mode.
     * Expected: both times the request is cancelled, the entry is as it was,
     * and nothing is reported as a failure.
     */
    holdInsightRequests()
    openAppAt(`/journal/${WALK}`)
    openMenu()
    press('Update insights for this entry')
    follow('Open the rain')
    await waitFor(() => expect(title()).toHaveValue('The rain'))
    expect(screen.queryByText('Updating insights')).toBeNull()

    follow('Open the walk')
    await waitFor(() => expect(title()).toHaveValue('The walk'))
    openMenu()
    press('Stop')
    await screen.findByRole('button', { name: 'Update insights for this entry' })
    expect(entry(WALK).indexed).toBe(false)

    press('Update insights for this entry')
    expect(requests).toHaveLength(2)
    act(() => useSettingsStore.setState({ privateMode: true }))
    await waitFor(() => expect(useIndexingStore.getState().entryRun).toBeNull())
    expect(screen.queryByText(/insights/i)).toBeNull()
    expect(entry(WALK).indexed).toBe(false)
  })

  it('gives the reason when an update fails', async () => {
    /**
     * A failure that only says "Failed" leaves the writer guessing. The page
     * says that it happened, and the menu says why, for as long as it takes
     * to be read.
     *
     * Input: update an entry with the menu closed; the provider refuses.
     * Expected: the header says insights were not updated; the menu holds the
     * provider's reason and offers to try again; once read, the header is
     * quiet again.
     */
    holdInsightRequests()
    openAppAt(`/journal/${WALK}`)
    openMenu()
    press('Update insights for this entry')
    escape()
    requests[0].refuse('Your credit balance is too low.')

    await screen.findByText('Insights not updated')
    openMenu()
    expect(screen.getByRole('alert')).toHaveTextContent('Your credit balance is too low.')
    expect(screen.getByRole('button', { name: 'Update insights for this entry' })).toBeEnabled()
    escape()
    expect(screen.queryByText('Insights not updated')).toBeNull()
  })

  it('leads to Settings when no provider is set up, with the last words saved', async () => {
    /**
     * Insights need an AI provider. Without one the menu says so and links to
     * the setting, which is one more way out of the page: words typed a moment
     * before must be in the journal by then.
     *
     * Input: no API key; type in an entry; open the menu; follow the link.
     * Expected: Settings opens at the provider, and the entry holds the words.
     */
    useSettingsStore.setState({ apiKey: '' })
    openAppAt(`/journal/${WALK}`)
    body().focus()
    type('Typed just before leaving')
    openMenu()
    expect(screen.queryByRole('button', { name: /update insights/i })).toBeNull()
    follow('Set one up in Settings')

    await screen.findByText('Settings page')
    expect(window.location.hash).toBe('#provider')
    expect(entry(WALK).content).toBe('Typed just before leaving')
  })

  it('gives the cursor back where it was, and keeps the page from turning meanwhile', async () => {
    /**
     * Reaching for the menu in the middle of a sentence must not cost the
     * writer their place. Escape closes the menu and only the menu. The keys
     * that turn the page belong to the page, not to the menu over it, and
     * they must not turn it under someone who is writing either.
     *
     * Input: put the cursor after the first word; open the menu by mouse;
     * press Cmd+]; press Escape; press Cmd+] again with the cursor in the
     * text; then once more with the cursor nowhere.
     * Expected: the same entry through all of it, with the cursor back after
     * the first word. Only the last Cmd+] turns the page.
     */
    openAppAt(`/journal/${WALK}`)
    const text = body() as HTMLTextAreaElement
    text.focus()
    text.setSelectionRange(3, 3)
    const button = screen.getByRole('button', { name: 'Entry details' })
    fireEvent.pointerDown(button)
    button.focus()
    fireEvent.click(button)
    expect(menu()).toContainElement(document.activeElement as HTMLElement)

    fireEvent.keyDown(document.activeElement!, { key: ']', metaKey: true })
    escape()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(text)
    expect([text.selectionStart, text.selectionEnd]).toEqual([3, 3])
    fireEvent.keyDown(text, { key: ']', metaKey: true })
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(title()).toHaveValue('The walk')

    text.blur()
    fireEvent.keyDown(document.body, { key: ']', metaKey: true })
    await waitFor(() => expect(title()).toHaveValue('The rain'))
  })

  it('asks before deleting, and keeps the last words when the answer is no', async () => {
    /**
     * Delete now sits in a menu, further from an accidental press, but it
     * still cannot be undone, so it still asks. Someone who says no goes on
     * writing from where they were. The file is only in the desktop app, so
     * in a browser there is no file to show.
     *
     * Input: type; open the menu; Delete entry; Cancel. Then Delete entry and
     * Delete.
     * Expected: after Cancel the words are saved and the cursor is back in the
     * text. After Delete the entry is gone and does not come back.
     */
    openAppAt(`/journal/${WALK}`)
    body().focus()
    type('Typed just before thinking about it')
    openMenu()
    expect(screen.queryByRole('button', { name: /^Show in/ })).toBeNull()
    press('Delete entry')
    press('Cancel')
    expect(document.activeElement).toBe(body())
    expect(entry(WALK).content).toBe('Typed just before thinking about it')

    openMenu()
    press('Delete entry')
    press('Delete')
    await waitFor(() => expect(entries().map((e) => e.id)).toEqual([RAIN]))
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(entries().map((e) => e.id)).toEqual([RAIN])
  })
})

describe('The size of the text', () => {
  it('stays as chosen when another entry opens, and closing the panel gives the cursor back', async () => {
    /**
     * Someone who needs larger text needs it for every entry. The choice used
     * to be forgotten each time an entry opened.
     *
     * Input: with the cursor in an entry, open "Text size", choose the largest
     * and press Escape; open another entry.
     * Expected: the text is 22 pixels in both, the size is in the settings,
     * and after Escape the cursor is back in the text.
     */
    useSettingsStore.setState({ entryTextSize: 20 })
    openAppAt(`/journal/${WALK}`)
    body().focus()
    press('Text size')
    expect(screen.getAllByRole('radio', { name: /^(14|16|18|20|22)$/ })).toHaveLength(5)
    expect(screen.getByRole('radio', { name: '20' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: '22' }))
    expect(body()).toHaveStyle({ fontSize: '22px' })
    escape()
    expect(document.activeElement).toBe(body())

    follow('Open the rain')
    await waitFor(() => expect(title()).toHaveValue('The rain'))
    expect(body()).toHaveStyle({ fontSize: '22px' })
    expect(useSettingsStore.getState().entryTextSize).toBe(22)
  })
})
