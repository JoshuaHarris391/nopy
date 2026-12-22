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

import { ContextView } from '../../components/context/ContextView'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'

const savedNote = {
  id: 'n1', title: 'Growing up by the sea', content: 'We moved when I was nine.', tags: ['childhood'],
  createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '2026-01-05T10:00:00.000Z',
}

const pressEscape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
const noteEditor = () => screen.queryByRole('dialog', { name: /^(New|Edit) note$/ })
const question = () => screen.queryByRole('dialog', { name: 'Discard your changes?' })

beforeEach(() => {
  idbStore.clear()
  localStorage.clear()
  useSettingsStore.setState({ journalPath: '', provider: 'anthropic', apiKey: '' })
  useJournalStore.setState({ entries: [], loaded: true })
  useProfileStore.setState({ profile: null, loaded: true })
  // Marked as loaded so the page does not try to download the model catalogue.
  useModelCatalogStore.setState({ loaded: true })
  useContextStore.setState({ notes: [savedNote], injection: {}, loaded: true })
  render(<MemoryRouter><ContextView /></MemoryRouter>)
})
afterEach(() => {
  cleanup()
})

describe('Leaving a context note', () => {
  it('asks before throwing away what was typed, and Escape in the question goes back to the note', () => {
    /**
     * A context note is written in a dialog, and nothing is stored until Save
     * is pressed. Escape used to close it on the spot, so one stray key lost
     * everything typed. Now the writer is asked first. The question is a second
     * dialog on top of the note, and both close on Escape, so one press must
     * only ever reach the one on top.
     *
     * Input: open a new note, type in it, press Escape; press Escape again;
     * press Escape a third time and choose Discard.
     * Expected: the question appears with "Keep writing" focused; the second
     * press removes the question, leaving the text in place and the cursor back
     * in it; Discard closes the note and nothing is saved.
     */
    fireEvent.click(screen.getByRole('button', { name: 'New note' }))
    const body = screen.getByPlaceholderText(/Write anything you want/)
    body.focus()
    fireEvent.change(body, { target: { value: 'Things I never told Dad.' } })

    pressEscape()
    expect(question()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keep writing' })).toHaveFocus()

    pressEscape()
    expect(question()).not.toBeInTheDocument()
    expect(noteEditor()).toBeInTheDocument()
    expect(body).toHaveValue('Things I never told Dad.')
    expect(body).toHaveFocus()

    pressEscape()
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(noteEditor()).not.toBeInTheDocument()
    expect(useContextStore.getState().notes).toEqual([savedNote])
  })

  it('asks on a click outside and on Cancel too, and the kept text can still be saved', async () => {
    /**
     * Escape is not the only way out: the dimmed area around the note and the
     * Cancel button close it as well, so they have to ask the same question.
     *
     * Input: open a saved note, change its title, click outside, choose Keep
     * writing; press Cancel, choose Keep writing; press Save.
     * Expected: the question appears both times, the new title survives, and
     * Save stores it and closes the note.
     */
    fireEvent.click(screen.getByText('Growing up by the sea'))
    const title = screen.getByDisplayValue('Growing up by the sea')
    fireEvent.change(title, { target: { value: 'The house by the sea' } })

    fireEvent.click(noteEditor()!)
    fireEvent.click(screen.getByRole('button', { name: 'Keep writing' }))
    expect(title).toHaveValue('The house by the sea')

    fireEvent.click(within(noteEditor()!).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep writing' }))
    expect(title).toHaveValue('The house by the sea')

    fireEvent.click(within(noteEditor()!).getByRole('button', { name: 'Save' }))
    expect(noteEditor()).not.toBeInTheDocument()
    await waitFor(() => expect(useContextStore.getState().notes[0].title).toBe('The house by the sea'))
  })

  it('closes without a question when nothing was changed', () => {
    /**
     * Asking every time would teach people to dismiss the question unread.
     * Somebody who only opened a note to read it has nothing to lose.
     *
     * Input: open a saved note and press Escape without typing.
     * Expected: the note closes at once and no question is shown.
     */
    fireEvent.click(screen.getByText('Growing up by the sea'))
    expect(noteEditor()).toBeInTheDocument()

    pressEscape()
    expect(noteEditor()).not.toBeInTheDocument()
    expect(question()).not.toBeInTheDocument()
  })
})
