import type { KeyboardEvent } from 'react'

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]'

/**
 * `onKeyDown` for a dialog: Tab and Shift+Tab go round the controls inside it.
 * Every step is made here rather than only the wrap at each end, because
 * WebKit skips buttons on Tab by default and would step straight out. Give the
 * dialog `tabIndex={-1}` so a click on its text keeps focus inside as well.
 */
export function keepTabInside(e: KeyboardEvent<HTMLElement>): void {
  if (e.key !== 'Tab') return
  const controls = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)]
  if (controls.length === 0) return
  e.preventDefault()
  const at = controls.indexOf(document.activeElement as HTMLElement)
  const next = e.shiftKey ? (at <= 0 ? controls.length - 1 : at - 1) : (at + 1) % controls.length
  controls[next].focus()
}
