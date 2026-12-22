import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup, waitFor, within } from '@testing-library/react'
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
    id, title, messages: [], summary: null, status: 'active', entryContext: null,
    createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '2026-01-05T10:00:00.000Z',
  }
}

/** The button that opens a conversation: its name starts with the title. */
const openButton = (title: string) => screen.queryByRole('button', { name: new RegExp(`^${title}`) })
const titles = () => useChatStore.getState().sessions.map((s) => s.title)

beforeEach(() => {
  idbStore.clear()
  localStorage.clear()
  const sessions = [makeSession('s1', 'Sleeping badly'), makeSession('s2', 'The new job'), makeSession('s3', 'Mum visiting')]
  sessions.forEach((s) => idbStore.set(`chat:session:${s.id}`, s))
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: '', sessionPanelCollapsed: false })
  useProfileStore.setState({ profile: null, loaded: true })
  useContextStore.setState({ notes: [], injection: {}, loaded: true })
  // Marked as loaded so the page does not try to download the model catalogue.
  useModelCatalogStore.setState({ loaded: true })
  useChatStore.setState({
    sessions: sessions.map(({ id, title, summary, createdAt, updatedAt, status }) => ({
      id, title, summary, createdAt, updatedAt, status, messageCount: 0, lastMessagePreview: '',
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
     * A deleted conversation cannot be brought back, and the bin sits close to
     * the title people click to open it. It used to delete at once. The
     * question names the conversation so the writer can see which one it is.
     * Afterwards the keyboard has to land on something real: the bin that was
     * pressed no longer exists, so focus moves to the next conversation.
     *
     * Input: press Delete on "The new job" and Cancel; press it again and
     * confirm.
     * Expected: after Cancel all three are still there and focus is back on the
     * bin; after confirming only that one is gone and focus is on "Mum visiting".
     */
    const bin = screen.getByRole('button', { name: 'Delete The new job' })
    bin.focus()
    fireEvent.click(bin)
    const question = screen.getByRole('dialog', { name: 'Delete this conversation?' })
    expect(question).toHaveTextContent('The new job')
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
    expect(titles()).toEqual(['Sleeping badly', 'The new job', 'Mum visiting'])
    expect(bin).toHaveFocus()

    fireEvent.click(bin)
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
    fireEvent.click(screen.getByRole('button', { name: 'Delete The new job' }))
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
     * Rename used to be a small picture inside the button that opens the
     * conversation. The keyboard cannot stop on a picture, so only a mouse
     * could rename. It is now a button of its own beside the first one (a
     * button inside a button is invalid HTML and confuses screen readers).
     * Leaving the field also saves, so Escape has to cancel without the field
     * closing and saving anyway.
     *
     * Input: focus Rename on "Sleeping badly" and press it; type "Sleep" and
     * press Enter; rename again, type "Oops" and press Escape.
     * Expected: the title becomes "Sleep" and stays "Sleep" after Escape. Both
     * times focus returns to the conversation in the list.
     */
    const rename = screen.getByRole('button', { name: 'Rename Sleeping badly' })
    expect(rename.parentElement!.closest('button')).toBeNull()
    rename.focus()
    expect(rename).toHaveFocus()
    fireEvent.click(rename)

    const field = screen.getByRole('textbox', { name: 'Conversation title' })
    expect(field).toHaveFocus()
    fireEvent.change(field, { target: { value: 'Sleep' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(openButton('Sleep')).toBeInTheDocument())
    expect(openButton('Sleep')).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Rename Sleep' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Rename Sleeping badly' }))
    const field = screen.getByRole('textbox', { name: 'Conversation title' })
    fireEvent.change(field, { target: { value: 'Sleep' } })
    fireEvent.blur(field)
    await waitFor(() => expect(titles()[0]).toBe('Sleep'))
  })
})
