import { useLayoutEffect, useMemo, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'
import { usePageMemoryStore } from '../../stores/pageMemoryStore'

/** Space left above the heading: the page's own top padding, so every section sits where the first one does. */
const TOP_GAP = 36

/**
 * Lands the reader on the section named in the address, such as
 * `/settings#provider`: that section goes to the top of the view and its
 * heading takes focus. Runs for every visit, including pressing a link to
 * Settings while already there, which only changes the address.
 *
 * - Coming Back wins: a page left at some offset returns to that offset, and
 *   focus is left alone.
 * - With no anchor, or one for a section that is not on the page (private mode
 *   hides several), the page opens at the top.
 *
 * The element's id is `settings-provider`, not `provider`: given an exact match
 * the browser jumps there by itself on Back, over the remembered offset.
 *
 * `scrollRef` is the scrolling element; its first child holds the sections.
 * Call after `useRememberedScroll`, which saves the offset this reads.
 */
export function useSettingsAnchor(scrollRef: RefObject<HTMLElement | null>): void {
  const { key, hash } = useLocation()
  // Read once per visit, before the page starts saving its own offset.
  const remembered = useMemo(() => usePageMemoryStore.getState().pages[key]?.scrollTop, [key])

  useLayoutEffect(() => {
    const pane = scrollRef.current
    if (!pane) return
    if (remembered !== undefined) {
      pane.scrollTop = remembered
      return
    }
    const id = hash.slice(1)
    const section = id ? document.getElementById(`settings-${id}`) : null
    if (!section || !pane.contains(section)) {
      pane.scrollTop = 0
      return
    }

    const land = () => {
      pane.scrollTop += section.getBoundingClientRect().top - pane.getBoundingClientRect().top - TOP_GAP
    }
    land()
    section.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true })

    // A section above may still grow (the provider's model list arrives late),
    // which would push this one down. Hold it in place until the reader takes over.
    if (typeof ResizeObserver === 'undefined' || !pane.firstElementChild) return
    const observer = new ResizeObserver(land)
    observer.observe(pane.firstElementChild)
    const release = () => observer.disconnect()
    const takesOver = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    takesOver.forEach((type) => window.addEventListener(type, release, { once: true, passive: true }))
    return () => {
      release()
      takesOver.forEach((type) => window.removeEventListener(type, release))
    }
  }, [key, hash, remembered, scrollRef])
}
