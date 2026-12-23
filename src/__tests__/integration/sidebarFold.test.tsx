import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, act, cleanup } from '@testing-library/react'

/** In-memory stand-in for idb-keyval: jsdom has no IndexedDB. */
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => {}),
  del: vi.fn(async () => {}),
}))

import App from '../../App'
import { useSettingsStore } from '../../stores/settingsStore'

/**
 * A window whose width the test controls. jsdom has no layout, so this answers
 * the app's `(max-width: Npx)` queries from `width` and tells listeners when
 * `resizeTo` changes it, as a browser does.
 */
let width = 1200
let listeners: (() => void)[] = []
const realMatchMedia = window.matchMedia

function resizeTo(next: number) {
  act(() => {
    width = next
    listeners.forEach((notify) => notify())
  })
}

/** Closes nopy and opens it again; settings come back from local storage. */
async function restart() {
  cleanup()
  await useSettingsStore.persist.rehydrate()
  render(<App />)
}

const folded = () => screen.queryByRole('button', { name: 'Expand sidebar' }) !== null
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  width = 1200
  listeners = []
  window.matchMedia = ((query: string) => ({
    get matches() {
      const max = /max-width: (\d+)px/.exec(query)
      return max ? width <= Number(max[1]) : false
    },
    addEventListener: (_: string, fn: () => void) => { listeners.push(fn) },
    removeEventListener: (_: string, fn: () => void) => { listeners = listeners.filter((l) => l !== fn) },
  })) as unknown as typeof window.matchMedia
  useSettingsStore.setState({ sidebarCollapsed: false, journalPath: '' })
})
afterEach(() => {
  cleanup()
  window.matchMedia = realMatchMedia
})

describe('Folding the sidebar', () => {
  it('is still folded after a restart', async () => {
    /**
     * The sidebar can be folded down to icons. That is the writer's own choice
     * about their workspace, so nopy must find it again next time. It used to
     * open the sidebar at every launch and throw the choice away.
     *
     * Input: a wide window; press "Collapse sidebar"; restart.
     * Expected: the sidebar is still folded.
     */
    render(<App />)
    press('Collapse sidebar')

    await restart()

    expect(folded()).toBe(true)
  })

  it('starts folded in a narrow window without forgetting that the writer keeps it open', async () => {
    /**
     * Below 1024px an open sidebar squeezes the page, so nopy folds it. That
     * is about the window, not the writer: it must not overwrite the choice
     * they made. They can still open it for now, and widening the window goes
     * back to what they chose.
     *
     * Input: the remembered choice is "open"; start nopy at 800px; open the
     * sidebar; widen to 1200px; narrow to 800px again.
     * Expected: folded at launch, open when asked, open when wide, folded
     * again when narrow, and the remembered choice is "open" throughout.
     */
    width = 800
    render(<App />)
    expect(folded()).toBe(true)
    expect(useSettingsStore.getState().sidebarCollapsed).toBe(false)

    press('Expand sidebar')
    expect(folded()).toBe(false)

    resizeTo(1200)
    expect(folded()).toBe(false)

    resizeTo(800)
    expect(folded()).toBe(true)
    expect(useSettingsStore.getState().sidebarCollapsed).toBe(false)
  })

  it('keeps the keyboard on the button that undoes it', () => {
    /**
     * Folded and open are two different footers, each with its own button.
     * Someone on the keyboard who presses one has it taken away under them,
     * and unless focus moves they start again from the top of the window.
     *
     * Input: focus and press "Collapse sidebar"; then press what has focus.
     * Expected: focus is on "Expand sidebar", then on "Collapse sidebar"
     * again. Opening nopy moves focus to neither.
     */
    render(<App />)
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).not.toHaveFocus()

    screen.getByRole('button', { name: 'Collapse sidebar' }).focus()
    press('Collapse sidebar')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveFocus()

    press('Expand sidebar')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveFocus()
  })
})
