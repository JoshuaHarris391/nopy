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
            <Route path="/chat" element={<ChatView />} />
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
const follow = (name: string) => fireEvent.click(screen.getByRole('link', { name }))
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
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
    expect(window.location.pathname).toBe('/chat')
    const saved = entries().filter((e) => e.content === 'I keep saying yes to things')
    expect(saved).toHaveLength(1)
    await screen.findByText('Go on.')

    act(() => { window.history.back() })
    await waitFor(() => expect(window.location.pathname).toBe(`/journal/${saved[0].id}`))
    await waitFor(() => expect(body()).toHaveValue('I keep saying yes to things'))
    press('Continue the conversation')
    await waitFor(() => expect(window.location.pathname).toBe('/chat'))
    await screen.findByText('Go on.')
    expect(streamChatResponse).toHaveBeenCalledTimes(1)
  })
})

void entry
