import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { caretLine } from '../../utils/caretLine'
import { keepTabInside } from '../../utils/keepTabInside'

/** Room kept between the panel and the window's edge. */
const MARGIN = 8
/** Space between the button and the panel. */
const GAP = 6

/** What the button that opens the panel must be given: `<button {...button}>`. */
export interface PopoverButton {
  ref: Ref<HTMLButtonElement>
  onPointerDown: () => void
  onClick: () => void
  'aria-haspopup': 'dialog'
  'aria-expanded': boolean
}

interface PopoverProps {
  /** Names the panel for screen readers. */
  label: string
  /** Draws the button. */
  trigger: (button: PopoverButton) => ReactNode
  /** Which edge of the button the panel lines up with. */
  align?: 'start' | 'end'
  /** Keep off the line the writer was on, if they came from a text. */
  clearOfWriting?: boolean
  /** Told before the panel is first painted, and when it has gone. */
  onOpenChange?: (open: boolean) => void
  style?: CSSProperties
  /** Drawn only while open. `[data-first-focus]` marks what gets focus; without it the panel does. */
  children: (close: () => void) => ReactNode
}

interface Band { top: number; bottom: number }

/** The line being written, in the window's own pixels, if focus came from a text. */
function writingLine(from: HTMLElement | null): Band | null {
  if (!(from instanceof HTMLTextAreaElement)) return null
  const { top, bottom } = caretLine(from)
  const start = from.getBoundingClientRect().top
  return { top: start + top, bottom: start + bottom }
}

/** Below the button, or above it, or on whichever side of `avoid` has room. Always inside the window. */
function place(button: DOMRect, width: number, height: number, align: 'start' | 'end', avoid: Band | null) {
  const inside = (at: number, size: number, room: number) => Math.max(MARGIN, Math.min(at, room - size - MARGIN))
  const spots = [button.bottom + GAP, button.top - GAP - height]
  if (avoid) spots.push(avoid.bottom + GAP, avoid.top - GAP - height)
  const fits = (top: number) =>
    top === inside(top, height, window.innerHeight) && !(avoid && top < avoid.bottom && top + height > avoid.top)
  return {
    left: inside(align === 'end' ? button.right - width : button.left, width, window.innerWidth),
    top: spots.find(fits) ?? inside(spots[0], height, window.innerHeight),
  }
}

/**
 * A small panel that opens from a button. It stays inside the window, closes on
 * Escape or a press outside it, and then gives focus back to whatever had it:
 * the button, or the text someone was in the middle of when they reached for it.
 *
 * It is drawn at document.body, because the pages it opens over scroll and clip.
 */
export function Popover({ label, trigger, align = 'start', clearOfWriting = false, onOpenChange, style, children }: PopoverProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  /** What had focus before the panel took it. */
  const cameFromRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  useLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })
  const close = useCallback(() => setOpen(false), [])

  useLayoutEffect(() => {
    const button = buttonRef.current
    const panel = panelRef.current
    if (!open || !button || !panel) return

    const putInPlace = () => {
      const avoid = clearOfWriting ? writingLine(cameFromRef.current) : null
      const { top, left } = place(button.getBoundingClientRect(), panel.offsetWidth, panel.offsetHeight, align, avoid)
      panel.style.top = `${top}px`
      panel.style.left = `${left}px`
    }
    const giveFocusBack = () => {
      const from = cameFromRef.current
      ;(from?.isConnected ? from : button).focus({ preventScroll: true })
    }
    const onPressOutside = (e: PointerEvent) => {
      const target = e.target as Node
      if (panel.contains(target) || button.contains(target)) return
      // Closed before the press does anything else, so another panel's button
      // finds focus where it was before this one opened.
      flushSync(close)
      // A press on something that takes focus keeps it. A press on nothing does not lose the writer's place.
      requestAnimationFrame(() => { if (document.activeElement === document.body) giveFocusBack() })
    }

    onOpenChangeRef.current?.(true)
    putInPlace()
    ;(panel.querySelector<HTMLElement>('[data-first-focus]') ?? panel).focus({ preventScroll: true })

    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(putInPlace)
    resized?.observe(panel)
    window.addEventListener('resize', putInPlace)
    window.addEventListener('scroll', putInPlace, true)
    document.addEventListener('pointerdown', onPressOutside, true)
    return () => {
      resized?.disconnect()
      window.removeEventListener('resize', putInPlace)
      window.removeEventListener('scroll', putInPlace, true)
      document.removeEventListener('pointerdown', onPressOutside, true)
      giveFocusBack()
      onOpenChangeRef.current?.(false)
    }
  }, [open, align, clearOfWriting, close])

  // The panel is the top layer: these keys must not reach the page under it.
  useKeyboardShortcut('escape', close, open)
  useKeyboardShortcut('mod+[', () => {}, open)
  useKeyboardShortcut('mod+]', () => {}, open)

  // Pressing a button takes focus from the text (or, in Safari, gives it to
  // nothing) before the click arrives, so where it was is noted on the press.
  const pressedFromRef = useRef<Element | null>(null)

  return (
    <>
      {trigger({
        ref: buttonRef,
        onPointerDown: () => { pressedFromRef.current = document.activeElement },
        onClick: () => {
          if (!open) {
            const from = pressedFromRef.current ?? document.activeElement
            cameFromRef.current = from instanceof HTMLElement && from !== document.body ? from : buttonRef.current
          }
          pressedFromRef.current = null
          setOpen(!open)
        },
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
      })}
      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={keepTabInside}
          style={{
            position: 'fixed', zIndex: 9999, outline: 'none',
            maxHeight: `calc(100vh - ${2 * MARGIN}px)`, maxWidth: `calc(100vw - ${2 * MARGIN}px)`, overflowY: 'auto',
            background: 'var(--parchment)', color: 'var(--ink)',
            border: '1px solid var(--stone)', borderRadius: 'var(--radius-surface)',
            boxShadow: '0 12px 32px var(--shadow-warm-deep)',
            animation: 'appIn var(--transition-fast)',
            ...style,
          }}
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  )
}
