import { useState, type FocusEvent } from 'react'

interface Reach {
  /** Whose panel is open. */
  open: string | null
  /** Under the pointer. */
  pointed: string | null
  /** Holds the keyboard's focus. */
  focused: string | null
}

const isKeyboardFocus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible')

/**
 * Which one of the rows in a list shows its buttons. It is decided here and not
 * by `:hover`, so that two rows can never show them at once.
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
      onPointerEnter: () => put('pointed', id),
      onPointerLeave: () => drop('pointed', id),
      onFocus: (e: FocusEvent) => { if (isKeyboardFocus(e)) put('focused', id) },
      onBlur: () => drop('focused', id),
    }),
  }
}
