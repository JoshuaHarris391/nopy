/** Room kept between a panel and the window's edge. */
export const MARGIN = 8
/** Space between a panel and what it is placed against. */
const GAP = 6

/** A strip across the window, in its own pixels. */
export interface Band { top: number; bottom: number }

interface Panel {
  button: Band & { left: number; right: number }
  /** Which edge of the button the panel lines up with. */
  align: 'start' | 'end'
  width: number
  height: number
  /** A line of text to leave in view, if there is one. */
  avoid: Band | null
  windowWidth: number
  windowHeight: number
}

/**
 * Where a panel opened from a button goes: below the button, or above it, or
 * against whichever side of `avoid` has room. Always inside the window, even
 * when that means lying over the line.
 */
export function placePanel({ button, align, width, height, avoid, windowWidth, windowHeight }: Panel): { top: number; left: number } {
  const inside = (at: number, size: number, room: number) => Math.max(MARGIN, Math.min(at, room - size - MARGIN))
  const spots = [button.bottom + GAP, button.top - GAP - height]
  if (avoid) spots.push(avoid.bottom + GAP, avoid.top - GAP - height)
  const fits = (top: number) =>
    top === inside(top, height, windowHeight) && !(avoid && top < avoid.bottom && top + height > avoid.top)
  return {
    left: inside(align === 'end' ? button.right - width : button.left, width, windowWidth),
    top: spots.find(fits) ?? inside(spots[0], height, windowHeight),
  }
}
