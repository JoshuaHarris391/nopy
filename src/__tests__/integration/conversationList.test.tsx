import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/** In-memory stand-in for IndexedDB, which jsdom does not have. */
const idbStore = new Map<unknown, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: unknown) => idbStore.get(key)),
  set: vi.fn(async (key: unknown, value: unknown) => {
    idbStore.set(key, value)
  }),
  del: vi.fn(async (key: unknown) => {
    idbStore.delete(key)
  }),
}))

import { ChatView } from '../../components/chat/ChatView'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ChatSession } from '../../types/chat'

function makeSession(id: string, title: string): ChatSession {
  return {
    id, title, summary: null, status: 'active', entryContext: null,
    createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '2026-01-05T10:00:00.000Z',
    messages: [{ id: `${id}-1`, role: 'assistant', content: `What about ${title}?`, timestamp: '2026-01-05T10:00:00.000Z' }],
  }
}

/** The button that opens a conversation: its name starts with the title. */
const openButton = (title: string) => screen.queryByRole('button', { name: new RegExp(`^${title}`) })
/** Open the menu of a conversation and choose something in it. */
const choose = (title: string, what: 'Rename' | 'Delete') => {
  fireEvent.click(options(title))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: what }))
}
const options = (title: string) => screen.getByRole('button', { name: `Options for ${title}` })
const titles = () => useChatStore.getState().sessions.map((s) => s.title)

beforeEach(() => {
  idbStore.clear()
  localStorage.clear()
  const sessions = [makeSession('s1', 'Sleeping badly'), makeSession('s2', 'The new job'), makeSession('s3', 'Mum visiting')]
  sessions.forEach((s) => idbStore.set(`chat:session:${s.id}`, s))
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: '' })
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  // Marked as loaded so the page does not try to download the model catalogue.
  useModelCatalogStore.setState({ loaded: true })
  useChatStore.setState({
    sessions: sessions.map(({ id, title, summary, createdAt, updatedAt, status }) => ({
      id, title, summary, createdAt, updatedAt, status, messageCount: 1,
    })),
    activeSession: null, activeSessionId: null, loaded: true,
  })
  render(<MemoryRouter><ChatView /></MemoryRouter>)
})
afterEach(() => {
  cleanup()
})

describe('Deleting a conversation', () => {
  it('asks first, keeps the conversation on Cancel, and removes it on Delete', async () => {
    /**
     * A deleted conversation cannot be brought back, and its menu sits close
     * to the title people click to open it. The question names the
     * conversation so the writer can see which one it is. Afterwards the
     * keyboard has to land on something real: the menu that was used no longer
     * exists, so focus moves to the next conversation.
     *
     * Input: choose Delete for "The new job" and Cancel; choose it again and
     * confirm.
     * Expected: after Cancel all three are still there and focus is back on the
     * menu's button; after confirming only that one is gone and focus is on
     * "Mum visiting".
     */
    const button = options('The new job')
    button.focus()
    choose('The new job', 'Delete')
    const question = screen.getByRole('dialog', { name: 'Delete this conversation?' })
    expect(question).toHaveTextContent('The new job')
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
    expect(titles()).toEqual(['Sleeping badly', 'The new job', 'Mum visiting'])
    expect(button).toHaveFocus()

    choose('The new job', 'Delete')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(openButton('The new job')).not.toBeInTheDocument())
    expect(titles()).toEqual(['Sleeping badly', 'Mum visiting'])
    expect(openButton('Mum visiting')).toHaveFocus()
  })

  it('keeps Tab inside the question while it is open', () => {
    /**
     * While a question covers the page, Tab must not wander to the controls
     * underneath: a person using the keyboard could no longer see where they
     * are, and could press something hidden behind the question.
     *
     * Input: open the delete question; press Tab twice, then Shift+Tab.
     * Expected: focus goes Cancel, Delete, Cancel again, then back to Delete.
     */
    choose('The new job', 'Delete')
    const question = within(screen.getByRole('dialog'))
    const cancel = question.getByRole('button', { name: 'Cancel' })
    const confirm = question.getByRole('button', { name: 'Delete' })
    const pressTab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey })

    expect(cancel).toHaveFocus()
    pressTab()
    expect(confirm).toHaveFocus()
    pressTab()
    expect(cancel).toHaveFocus()
    pressTab(true)
    expect(confirm).toHaveFocus()
  })
})

describe('Renaming a conversation', () => {
  it('can be done from the keyboard, with Enter to save and Escape to cancel', async () => {
    /**
     * The menu's button stands beside the one that opens the conversation,
     * because a button inside a button is invalid HTML and confuses screen
     * readers. Its panel opens with the keyboard on Rename. Leaving the field
     * also saves, so Escape has to cancel without the field closing and saving
     * anyway.
     *
     * Input: open the menu of "Sleeping badly" and choose Rename; type "Sleep"
     * and press Enter; rename again, type "Oops" and press Escape.
     * Expected: the title becomes "Sleep" and stays "Sleep" after Escape. Both
     * times focus returns to the conversation in the list.
     */
    const button = options('Sleeping badly')
    expect(button.parentElement!.closest('button')).toBeNull()
    button.focus()
    fireEvent.click(button)
    const rename = screen.getByRole('button', { name: 'Rename' })
    expect(rename).toHaveFocus()
    fireEvent.click(rename)

    const field = screen.getByRole('textbox', { name: 'Conversation title' })
    expect(field).toHaveFocus()
    fireEvent.change(field, { target: { value: 'Sleep' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(openButton('Sleep')).toBeInTheDocument())
    expect(openButton('Sleep')).toHaveFocus()

    choose('Sleep', 'Rename')
    const again = screen.getByRole('textbox', { name: 'Conversation title' })
    fireEvent.change(again, { target: { value: 'Oops' } })
    fireEvent.keyDown(again, { key: 'Escape' })
    fireEvent.blur(again)
    expect(openButton('Sleep')).toHaveFocus()
    expect(titles()[0]).toBe('Sleep')
  })

  it('saves the new title when the writer clicks somewhere else', async () => {
    /**
     * People often finish a rename by clicking away rather than pressing
     * Enter. What they typed should be kept.
     *
     * Input: rename "Sleeping badly" to "Sleep", then leave the field.
     * Expected: the conversation is now called "Sleep".
     */
    choose('Sleeping badly', 'Rename')
    const field = screen.getByRole('textbox', { name: 'Conversation title' })
    fireEvent.change(field, { target: { value: 'Sleep' } })
    fireEvent.blur(field)
    await waitFor(() => expect(titles()[0]).toBe('Sleep'))
  })
})

describe('The first conversation in the list', () => {
  it('can be renamed, and gives its place to the next one when it is deleted', async () => {
    /**
     * The conversation last written in used to be on a card of its own, taken
     * out of the list. Now it is the first row and behaves like any other: the
     * next one takes its place when it goes, and the keyboard carries on there.
     *
     * Input: set up a provider; rename the first conversation with Enter;
     * delete it.
     * Expected: the new name is in the list and focus is on it. After deleting,
     * "The new job" is first and has the focus.
     */
    act(() => useSettingsStore.setState({ apiKey: 'made-up' }))
    const first = () => within(screen.getAllByRole('listitem')[0])
    choose('Sleeping badly', 'Rename')
    const field = first().getByRole('textbox', { name: 'Conversation title' })
    fireEvent.change(field, { target: { value: 'Sleep' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(first().getByRole('button', { name: /^Sleep/ })).toHaveFocus())

    options('Sleep').focus()
    choose('Sleep', 'Delete')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(first().getByRole('button', { name: /^The new job/ })).toHaveFocus())
  })
})

describe('The menu button of a conversation', () => {
  it('shows on one row at a time, and stays while its panel is open', () => {
    /**
     * In the real app the old icons once stayed on four rows at the same time.
     * Now one place decides which row shows its button, so that two never can.
     * A button nobody sees is still there for screen readers.
     *
     * Input: point at the first row, then at the second without the first
     * being told that the pointer left. Open the second row's menu and point
     * at the third. Close the menu.
     * Expected: only the row last pointed at shows its button and stands on
     * paper, except that an open menu keeps its own.
     */
    const all = ['Sleeping badly', 'The new job', 'Mum visiting']
    const row = (title: string) => options(title).closest('li')!
    const showing = () => {
      const shown = all.filter((title) => options(title).style.opacity === '1')
      expect(all.filter((title) => row(title).classList.contains('conversation-row--shown'))).toEqual(shown)
      return shown
    }
    expect(showing()).toEqual([])
    fireEvent.pointerEnter(row('Sleeping badly'))
    expect(showing()).toEqual(['Sleeping badly'])
    fireEvent.pointerEnter(row('The new job'))
    expect(showing()).toEqual(['The new job'])

    fireEvent.click(options('The new job'))
    fireEvent.pointerEnter(row('Mum visiting'))
    expect(showing()).toEqual(['The new job'])
    fireEvent.click(options('The new job'))
    expect(showing()).toEqual(['Mum visiting'])
    fireEvent.pointerLeave(row('Mum visiting'))
    expect(showing()).toHaveLength(0)
  })
})
