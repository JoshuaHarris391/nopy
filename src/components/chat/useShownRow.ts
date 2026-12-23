import { useState, type FocusEvent, type PointerEvent } from 'react'

interface Reach {
  /** Whose panel is open. */
  open: string | null
  /** Under the pointer, or tapped last. */
  pointed: string | null
  /** Holds the keyboard's focus. */
  focused: string | null
}

const isTouch = (e: PointerEvent) => e.pointerType === 'touch'
const isKeyboardFocus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible')

/**
 * Which one of the rows in a list shows what it keeps for when it is pointed at:
 * a conversation its menu, a message its time. It is decided here and not
 * by `:hover`, so that two rows can never show theirs at once.
 */
export function useShownRow() {
  const [reach, setReach] = useState<Reach>({ open: null, pointed: null, focused: null })
  const put = (part: keyof Reach, id: string) => setReach((r) => ({ ...r, [part]: id }))
  const drop = (part: keyof Reach, id: string) => setReach((r) => (r[part] === id ? { ...r, [part]: null } : r))

  return {
    shownRow: reach.open ?? reach.pointed ?? reach.focused,
    onOpenChange: (id: string, open: boolean) => (open ? put : drop)('open', id),
    /** For the row's own element. */
    rowProps: (id: string) => ({
      // A finger "leaves" as soon as it is lifted, so a tap counts until the next
      // one. A finger that scrolls the page is not lifted, but cancelled.
      onPointerEnter: (e: PointerEvent) => { if (!isTouch(e)) put('pointed', id) },
      onPointerLeave: (e: PointerEvent) => { if (!isTouch(e)) drop('pointed', id) },
      onPointerUp: (e: PointerEvent) => { if (isTouch(e)) put('pointed', id) },
      onFocus: (e: FocusEvent) => { if (isKeyboardFocus(e)) put('focused', id) },
      onBlur: () => drop('focused', id),
    }),
  }
}
