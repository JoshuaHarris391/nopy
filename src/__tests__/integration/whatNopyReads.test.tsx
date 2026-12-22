import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, act, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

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

/** Only the provider is faked. It keeps what it was sent. */
const { stream } = vi.hoisted(() => ({ stream: vi.fn() }))
vi.mock('../../services/anthropic', () => ({
  streamChatResponse: stream,
  sendMessage: vi.fn(async () => 'A title'),
  sendMessageStreaming: vi.fn(),
  fetchModels: vi.fn(async () => []),
  getClient: vi.fn(),
}))

import { ContextView } from '../../components/context/ContextView'
import { ChatView } from '../../components/chat/ChatView'
import { conversationReserve } from '../../services/contextAssembler'
import { useChatStore } from '../../stores/chatStore'
import { useContextStore } from '../../stores/contextStore'
import { useJournalStore } from '../../stores/journalStore'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useProfileStore } from '../../stores/profileStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { SYSTEM_PROFILE_ID, SYSTEM_INDEX_ID, type ContextNote } from '../../types/context'
import { makeEntry } from '../fixtures/insight'

const note = (id: string, title: string, content: string): ContextNote => ({
  id, title, content, tags: [], createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '2026-01-05T10:00:00.000Z',
})
/** Puts these notes on the page, with the ones in `read` chosen, in that order. */
const setNotes = (notes: ContextNote[], read: string[] = []) =>
  useContextStore.setState({ notes, injection: Object.fromEntries(read.map((id, order) => [id, { id, injected: true, order }])), loaded: true })

const show = () => render(
  <MemoryRouter initialEntries={['/context']}>
    <Routes><Route path="/context" element={<ContextView />} /></Routes>
  </MemoryRouter>,
)

/** Sends a message to the companion and gives back the instructions that went to the provider with it. */
async function promptSent(): Promise<string> {
  stream.mockClear()
  await useChatStore.getState().createSession()
  await act(async () => { render(<MemoryRouter initialEntries={['/chat']}><ChatView /></MemoryRouter>) })
  const box = await screen.findByPlaceholderText(/share what's on your mind/i)
  await act(async () => { fireEvent.change(box, { target: { value: 'Hello' } }) })
  await act(async () => { fireEvent.keyDown(box, { key: 'Enter' }) })
  await waitFor(() => expect(stream).toHaveBeenCalled())
  const system = stream.mock.calls[0][2] as string
  cleanup()
  return system
}

beforeEach(() => {
  idbStore.clear()
  localStorage.clear()
  stream.mockImplementation(async (...args: unknown[]) => { (args[6] as (text: string) => void)('Hello.') })
  useSettingsStore.setState({
    journalPath: '', provider: 'anthropic', apiKey: 'test', privateMode: false,
    maxOutputTokens: 4096, modelContextWindowOverride: null, journalIndexLimit: 30,
  })
  useJournalStore.setState({ entries: [], loaded: true })
  useProfileStore.setState({ profile: null, loaded: true })
  // Marked as loaded so the page does not try to download the model catalogue.
  useModelCatalogStore.setState({ loaded: true })
})
afterEach(() => cleanup())

describe('What nopy reads: the meter', () => {
  it('says what will be left out exactly when the prompt leaves it out', async () => {
    /**
     * Every model can take only so much text. When the chosen items do not
     * fit, the prompt leaves out the ones that are too big, and the companion
     * then replies as if it had never seen them. The writer has to be told,
     * and told the truth: a warning that comes one step early or late is wrong
     * at the moment it matters.
     *
     * Input: a short note and a long one, both read. The model's size is set
     * so that they need one token less than there is room for, then exactly
     * the room there is, then one token more.
     * Expected: at the first two sizes the page says it is getting full and
     * both notes are sent. At the last it names the long note as left out,
     * and the message to the companion has the short note only.
     */
    setNotes([note('short', 'The dog', 'She is called Pepper.'), note('long', 'Growing up by the sea', 'The tide came in. '.repeat(60))], ['short', 'long'])
    show()
    const numbers = screen.getByRole('meter').getAttribute('aria-valuetext')!
    const needed = Number(/About ([\d,]+) of/.exec(numbers)![1].replace(/,/g, ''))
    cleanup()

    // The model size that leaves exactly `room` tokens for what the companion reads.
    const sizeFor = (room: number) => {
      let size = room
      while (size - 4096 - conversationReserve(size) < room) size++
      return size
    }

    for (const [room, fits] of [[needed + 1, true], [needed, true], [needed - 1, false]] as const) {
      useSettingsStore.setState({ modelContextWindowOverride: sizeFor(room) })
      show()
      expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', expect.stringContaining(`of ${room.toLocaleString()} tokens`))
      const words = fits ? 'Getting full' : 'Too full: some items will be left out'
      expect(screen.getByText(words)).toBeInTheDocument()
      expect(screen.queryByText(/^Left out: /)?.textContent.trim() ?? null).toBe(fits ? null : 'Left out: Growing up by the sea.')
      cleanup()

      const prompt = await promptSent()
      expect(prompt.includes('The tide came in.')).toBe(fits)
      expect(prompt).toContain('She is called Pepper.')
    }
  })

  it('says so when a small local model has no room for anything', async () => {
    /**
     * A model on the writer's own computer is often loaded with a small
     * context. The companion's instructions alone can be larger than that, so
     * nothing the writer chooses is ever read. Without a word about it they
     * would keep adding notes that go nowhere.
     *
     * Input: the local provider, whose server does not answer, so nopy assumes
     * a small model. One very short note is read.
     * Expected: the page says it is too full, names the note, gives the reason
     * and links to the choice of model.
     */
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    useSettingsStore.setState({ provider: 'local', localModel: 'demo-model', localBaseUrl: 'http://localhost:1234/v1' })
    setNotes([note('dog', 'The dog', 'She is called Pepper.')], ['dog'])
    await act(async () => { show() })

    expect(screen.getByText('Too full: some items will be left out')).toBeInTheDocument()
    expect(screen.getByText(/Left out: The dog\./)).toHaveTextContent('The companion’s own instructions fill what this model can take.')
    expect(screen.getByRole('link', { name: 'Choose a larger model' })).toHaveAttribute('href', '/settings#provider')
    vi.restoreAllMocks()
  })
})

describe('What nopy reads: the recent entries', () => {
  it('says how many are read, or that there are none and where to make them', () => {
    /**
     * The companion does not read whole entries here. It reads the summaries
     * that an update of insights writes. Until that has been done there is
     * nothing to read, and the card has to say where to start.
     *
     * Input: one entry without insights; then three with, and a limit of two.
     * Expected: a link to Insights first, then the number that is really read.
     */
    setNotes([], [SYSTEM_PROFILE_ID, SYSTEM_INDEX_ID])
    useJournalStore.setState({ entries: [makeEntry({ indexed: false, insight: null, summary: null })] })
    show()
    const reads = screen.getByRole('region', { name: 'Reads' })
    expect(within(reads).getByText(/No entries have insights yet/)).toBeInTheDocument()
    expect(within(reads).getByRole('link', { name: 'Go to Insights' })).toHaveAttribute('href', '/insights')

    act(() => {
      useSettingsStore.setState({ journalIndexLimit: 2 })
      useJournalStore.setState({ entries: [makeEntry(), makeEntry(), makeEntry()] })
    })
    expect(within(reads).getByText('Summaries of your last 2 entries.')).toBeInTheDocument()
  })
})
