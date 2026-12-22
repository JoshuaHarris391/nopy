import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, act, cleanup } from '@testing-library/react'

/** In-memory stand-in for idb-keyval: jsdom has no IndexedDB. */
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => {}),
  del: vi.fn(async () => {}),
}))

import { NoticeStack } from '../../app/NoticeStack'
import { useNotificationStore } from '../../stores/notificationStore'

beforeEach(() => useNotificationStore.getState().clear())
afterEach(() => {
  cleanup()
  useNotificationStore.getState().clear()
})

describe('Notices', () => {
  it('announces an error at once, and it can be dismissed from the keyboard', () => {
    /**
     * Notices appear away from where the writer is looking, so someone using a
     * screen reader only learns of one if it is announced. Screen readers
     * announce text added to a "live region": role="alert" interrupts, which
     * suits an error, and role="status" waits its turn, which suits news. The
     * region has to be on the page before the text arrives, or it is missed.
     *
     * Input: open nopy with no notices; an error and a success arrive; move
     * focus to the error's dismiss button and press it.
     * Expected: both regions exist from the start; the error lands in the
     * alert region and the success in the status one; after dismissing, the
     * error is gone and the success stays.
     */
    render(<NoticeStack />)
    const alerts = screen.getByRole('alert')
    const news = screen.getByRole('status')
    expect(alerts).toBeEmptyDOMElement()

    act(() => {
      const { push } = useNotificationStore.getState()
      push({ kind: 'success', title: 'Indexing complete', message: '3 entries indexed.' })
      push({ kind: 'error', title: 'Could not reach the model', message: 'Check your connection.' })
    })
    expect(alerts).toHaveTextContent('Could not reach the model')
    expect(news).toHaveTextContent('Indexing complete')

    // A native, focusable button is what makes Enter and Space work; jsdom does not turn keys into clicks.
    const dismiss = alerts.querySelector('button')!
    dismiss.focus()
    expect(dismiss).toHaveFocus()
    expect(dismiss).toHaveAccessibleName('Dismiss notification')
    fireEvent.click(document.activeElement!)

    expect(alerts).toBeEmptyDOMElement()
    expect(news).toHaveTextContent('Indexing complete')
  })
})
