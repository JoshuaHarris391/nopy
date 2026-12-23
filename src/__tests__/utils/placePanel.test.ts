import { describe, it, expect } from 'vitest'
import { placePanel } from '../../utils/placePanel'

/** nopy's smallest window. */
const SMALLEST = { windowWidth: 800, windowHeight: 600 }
/** The date under an entry's title. */
const date = { top: 214, bottom: 236, left: 108, right: 336 }
const calendar = { width: 376, height: 270 }

describe('Placing a panel that opens from a button', () => {
  it('keeps a calendar off the line being written, above it or below it', () => {
    /**
     * The calendar is nearly half as tall as nopy's smallest window. Opened
     * straight under the date it lies over the first lines of the entry, and
     * the writer loses sight of what they were in the middle of saying.
     *
     * Input: open it with the cursor nowhere, on the first line (268 to 304),
     * then on a line near the bottom (484 to 520).
     * Expected: under the date when there is nothing to avoid; under the first
     * line; and for the last, directly above it.
     */
    const top = (avoid: { top: number; bottom: number } | null) =>
      placePanel({ button: date, align: 'start', ...calendar, avoid, ...SMALLEST }).top
    expect(top(null)).toBe(242)
    expect(top({ top: 268, bottom: 304 })).toBe(310)
    expect(top({ top: 484, bottom: 520 })).toBe(208)
  })

  it('never leaves the window, whichever corner the button is in', () => {
    /**
     * A panel partly outside the window hides some of its choices, and there
     * is no way to scroll to them.
     *
     * Input: a 288 by 250 panel from a small button in each corner of the
     * smallest window.
     * Expected: the whole panel is inside every time, 8 pixels from the edge
     * or more.
     */
    for (const left of [0, 768]) {
      for (const top of [0, 568]) {
        const button = { left, right: left + 32, top, bottom: top + 32 }
        const spot = placePanel({ button, align: 'end', width: 288, height: 250, avoid: null, ...SMALLEST })
        expect(spot.left).toBeGreaterThanOrEqual(8)
        expect(spot.left + 288).toBeLessThanOrEqual(792)
        expect(spot.top).toBeGreaterThanOrEqual(8)
        expect(spot.top + 250).toBeLessThanOrEqual(592)
      }
    }
  })
})
