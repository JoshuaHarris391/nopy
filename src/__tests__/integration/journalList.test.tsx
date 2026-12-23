import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, cleanup, act, within } from '@testing-library/react'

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

import App from '../../App'
import { useJournalStore } from '../../stores/journalStore'
import { useJournalNavStore } from '../../stores/journalNavStore'
import { useNavigationStore } from '../../stores/navigationStore'
import { usePageMemoryStore } from '../../stores/pageMemoryStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { makeEntry } from '../fixtures/insight'

const RAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

/** The whole app, with its real routes, opened at an address. */
function openAt(path: string) {
  window.history.replaceState(null, '', path)
  return render(<App />)
}

const expectPath = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path))
const searchBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Search entries' })
/** The address changes a moment before the page does, so after going somewhere wait for the list itself. */
const listShown = async () => {
  await expectPath('/journal/list')
  await screen.findByRole('textbox', { name: 'Search entries' })
}
const entryLinks = () => within(screen.getByRole('table')).queryAllByRole('link').map((a) => a.textContent)

beforeEach(() => {
  idbStore.clear()
  useSettingsStore.setState({ privateMode: false, journalPath: '', apiKey: '' })
  useNavigationStore.setState({ entries: [], index: -1 })
  usePageMemoryStore.getState().clear()
  useJournalNavStore.getState().clear()
  useJournalStore.setState({
    entries: [
      makeEntry({ id: RAIN, title: 'September rain', content: 'Rain on the roof.', createdAt: new Date(2026, 8, 1, 10).toISOString(), tags: ['housing'], summary: 'A quiet night in.' }),
      makeEntry({ id: 'untitled', title: '', content: '## Woke early\n\nThe **kitchen** was cold.', createdAt: new Date(2025, 5, 4, 10).toISOString(), tags: [], summary: null }),
      makeEntry({ id: 'march', title: 'March morning', content: 'Coffee.', createdAt: new Date(2025, 2, 10, 10).toISOString(), tags: [], summary: null }),
    ],
    loaded: true,
    lastError: null,
  })
})
afterEach(() => {
  cleanup()
  window.getSelection()?.removeAllRanges()
  window.history.replaceState(null, '', '/')
})

describe('All entries: the journal as a list', () => {
  it('is searched in private mode, and shows nothing the AI wrote', async () => {
    /**
     * This list is the only search nopy has. It used to sit with the AI pages,
     * so switching on private mode took it away. It is a page of the journal
     * now. Private mode promises that nothing made by AI is shown, so tags,
     * summaries and the detail are gone, and a search does not look in them: a
     * result nobody can explain would give them away.
     *
     * Input: private mode on. Press Search on the month page; look for
     * "quiet night", which is only in a summary; look for "roof", which the
     * writer wrote; open the result.
     * Expected: the cursor is in the search box; only the columns Date, Title
     * and Mood; no result, then one; the entry opens.
     */
    useSettingsStore.setState({ privateMode: true })
    openAt('/journal/books/2026/09')
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    await listShown()

    expect(searchBox()).toHaveFocus()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Date', 'Title', 'Mood'])
    expect(screen.queryByText('housing')).toBeNull()
    expect(screen.queryByText('A quiet night in.')).toBeNull()
    expect(screen.queryByRole('button', { name: /details for/ })).toBeNull()

    fireEvent.change(searchBox(), { target: { value: 'quiet night' } })
    expect(entryLinks()).toEqual([])
    fireEvent.change(searchBox(), { target: { value: 'roof' } })
    expect(entryLinks()).toEqual(['September rain'])

    fireEvent.click(screen.getByRole('link', { name: 'September rain' }))
    await expectPath(`/journal/${RAIN}`)
  })

  it.each(['/chat', '/context', '/profile', '/insights'])('private mode still hides %s', async (path) => {
    /**
     * Moving the list out of the group of pages that private mode hides must
     * not let any of the others out with it.
     *
     * Input: private mode on; open the address of an AI page.
     * Expected: the reader is sent to the journal's newest month.
     */
    useSettingsStore.setState({ privateMode: true })
    openAt(path)
    await expectPath('/journal/books/2026/09')
  })

  it('an old /index link lands on the list, and Back from an entry finds the search still there', async () => {
    /**
     * The page used to be at /index, and links to that address remain. They
     * must arrive at the same page, with the same way back. The title is a
     * real link, so it can be reached with Tab and opened with Enter, which a
     * browser turns into a click on the link.
     *
     * Input: open /index; search "rain"; show the row's detail; focus the
     * title link and open it; press "Back to All entries".
     * Expected: the address becomes /journal/list; after Back, the search, the
     * open detail and the tint on the row are there.
     */
    openAt('/index')
    await listShown()
    fireEvent.change(searchBox(), { target: { value: 'rain' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show details for September rain' }))

    const link = screen.getByRole('link', { name: 'September rain' })
    link.focus()
    expect(link).toHaveFocus()
    fireEvent.click(link)
    await expectPath(`/journal/${RAIN}`)

    fireEvent.click(await screen.findByRole('button', { name: 'Back to All entries' }))
    await listShown()
    expect(searchBox()).toHaveValue('rain')
    expect(entryLinks()).toEqual(['September rain'])
    expect(screen.getByRole('button', { name: 'Hide details for September rain' })).toHaveAttribute('aria-expanded', 'true')
    expect(document.querySelector(`tr[data-entry-id="${RAIN}"]`)).toHaveClass('entry-card--returned')
  })

  it('heads each year when several show, and none when one is chosen', () => {
    /**
     * Rows give only the day and month, so that a date stays on one line.
     * Something else has to say the year.
     *
     * Input: entries in 2026 and 2025; then choose 2025.
     * Expected: headings 2026 and 2025; then no headings.
     */
    openAt('/journal/list')
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['2026', '2025'])

    fireEvent.change(screen.getByRole('combobox', { name: 'Year' }), { target: { value: '2025' } })
    expect(screen.queryAllByRole('rowheader')).toEqual([])
    expect(entryLinks()).toHaveLength(2)
  })

  it.each(['woke early the kitchen', 'wednesday 4 june 2025'])('finds an untitled entry by "%s"', (search) => {
    /**
     * An entry without a title is called by the start of its text in this
     * list, and by its date on every other page. A person will look for the
     * name they saw, so both have to work, without knowing about the markdown
     * marks between the words.
     *
     * Input: an untitled entry of 4 June 2025 that starts "## Woke early" and
     * then "The **kitchen** was cold."; search for how each page names it.
     * Expected: that entry alone, shown by its opening words.
     */
    openAt('/journal/list')
    fireEvent.change(searchBox(), { target: { value: search } })
    expect(entryLinks()).toEqual(['Woke early The kitchen was cold.'])
  })

  it('a click opens the entry once, and selecting text does not open it', async () => {
    /**
     * The row and the link inside it both open the entry. If both answered
     * one click, Back would need two presses. And a person who drags across a
     * summary to copy it ends that drag with a click, which must not take the
     * page away.
     *
     * Input: select the summary's text and release the mouse; clear the
     * selection and click the link; go back; click the summary.
     * Expected: still on the list; one new page in the history; then the entry.
     */
    openAt('/journal/list')
    const summary = screen.getByText('A quiet night in.')
    window.getSelection()!.selectAllChildren(summary)
    fireEvent.click(summary, { detail: 1 })
    expect(window.location.pathname).toBe('/journal/list')

    window.getSelection()!.removeAllRanges()
    const pushed = vi.spyOn(window.history, 'pushState')
    fireEvent.click(screen.getByRole('link', { name: 'September rain' }), { detail: 1 })
    await expectPath(`/journal/${RAIN}`)
    expect(pushed).toHaveBeenCalledTimes(1)
    pushed.mockRestore()

    act(() => window.history.back())
    await listShown()
    fireEvent.click(await screen.findByText('A quiet night in.'), { detail: 1 })
    await expectPath(`/journal/${RAIN}`)
  })
})

describe('Entry cards on the month page', () => {
  it('previews a markdown entry as plain words', () => {
    /**
     * Entries are markdown files, and cards used to show the raw text, marks
     * and all. A card is for recognising an entry at a glance.
     *
     * Input: June 2025, with an entry "## Woke early / The **kitchen** was cold."
     * Expected: the card has the words and no # or *.
     */
    openAt('/journal/books/2025/06')
    const card = document.querySelector('[data-entry-id="untitled"]')!
    expect(card).toHaveTextContent('Woke early The kitchen was cold.')
    expect(card.textContent).not.toMatch(/[#*]/)
  })
})
