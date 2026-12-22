import { useEffect, useRef, type RefObject } from 'react'

type Shortcut = 'mod+s' | 'mod+enter' | 'escape' | 'mod+[' | 'mod+]'

function matches(e: KeyboardEvent, shortcut: Shortcut): boolean {
  switch (shortcut) {
    case 'mod+s':     return (e.metaKey || e.ctrlKey) && e.key === 's'
    case 'mod+enter': return (e.metaKey || e.ctrlKey) && e.key === 'Enter'
    case 'escape':    return e.key === 'Escape'
    case 'mod+[':     return (e.metaKey || e.ctrlKey) && e.key === '['
    case 'mod+]':     return (e.metaKey || e.ctrlKey) && e.key === ']'
  }
}

interface Binding {
  shortcut: Shortcut
  handlerRef: RefObject<() => void>
}

/** Every live binding, oldest first. The newest one for a key is the top layer. */
const bindings: Binding[] = []

// One listener serves them all. With a listener each, the first handler could
// close its dialog before the next listener ran, and the same press would then
// reach the layer underneath.
function dispatch(e: KeyboardEvent) {
  const top = bindings.findLast((b) => matches(e, b.shortcut))
  if (!top) return
  e.preventDefault()
  // Holding Escape down must not close one layer after another.
  if (e.repeat && top.shortcut === 'escape') return
  top.handlerRef.current()
}

/**
 * Run `handler` on a shortcut while `enabled`. When several components bind the
 * same shortcut, only the one enabled last hears it, so Escape closes the
 * dialog on top and not the one behind it. A component that stays mounted while
 * closed must pass `enabled` as false, or it swallows the key.
 */
export function useKeyboardShortcut(shortcut: Shortcut, handler: () => void, enabled = true): void {
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler
  })

  useEffect(() => {
    if (!enabled) return
    const binding: Binding = { shortcut, handlerRef }
    if (bindings.length === 0) window.addEventListener('keydown', dispatch)
    bindings.push(binding)
    return () => {
      bindings.splice(bindings.indexOf(binding), 1)
      if (bindings.length === 0) window.removeEventListener('keydown', dispatch)
    }
  }, [shortcut, enabled])
}
