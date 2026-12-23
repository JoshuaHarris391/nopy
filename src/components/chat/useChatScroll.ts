import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { ChatSession } from '../../types/chat'

/**
 * Scroll behavior for the chat message area: glides toward the bottom as the
 * page gets longer (as long as the user is near the bottom), stops
 * chasing when they scroll up to read, and snaps hard to the bottom when
 * they send a new message or open another conversation.
 */
export function useChatScroll(session: ChatSession | null) {
  const sessionId = session?.id
  /** What scrolls with the messages above the first of them. */
  const headRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isNearBottomRef = useRef(true)
  const rafRef = useRef<number | null>(null)

  // Glide to the bottom: gather speed, then slow down towards the end
  const smoothScrollToBottom = useCallback(() => {
    if (rafRef.current !== null) return // already running
    const el = scrollContainerRef.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.scrollTop = el.scrollHeight
      return
    }

    let speed = 0
    const tick = () => {
      const before = el.scrollTop
      const left = el.scrollHeight - el.clientHeight - before
      // At most 12% of what is left per frame feels smooth but responsive. In
      // whole pixels, because a browser may drop a fraction and never arrive.
      speed = Math.min(left * 0.12, speed + Math.max(0.5, left * 0.02))
      el.scrollTop = before + Math.ceil(speed)
      rafRef.current = el.scrollTop === before ? null : requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [])

  // A conversation opens at its end, where the writer left off, without
  // travelling there.
  useLayoutEffect(() => {
    isNearBottomRef.current = true
    const el = scrollContainerRef.current
    if (sessionId && el) el.scrollTop = el.scrollHeight
  }, [sessionId])

  // Cancel any in-flight scroll animation on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null // or the next one would think it is still running
    }
  }, [])

  const lastTopRef = useRef(0)
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const goingUp = el.scrollTop < lastTopRef.current
    lastTopRef.current = el.scrollTop
    if (distFromBottom < 80) isNearBottomRef.current = true
    // Only the writer scrolls up. On its way down to a long new message the
    // page can still be far from the end, and must carry on.
    else if (goingUp) {
      isNearBottomRef.current = false
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [])

  // What is said makes the page longer, and it glides along. It goes by the
  // height of the page: a reply appears later than it arrives.
  // The message box and the line under it grow and take room from the messages, and a
  // name that arrives can be longer than the line kept for it. Someone reading
  // the end should still see the end, and someone reading further up the same
  // words. (WebKit does not see to that itself, so `overflow-anchor` is off.)
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const head = headRef.current
    let headHeight = head?.offsetHeight ?? 0
    const words = el.firstElementChild
    const observer = new ResizeObserver((changes) => {
      if (changes.every((change) => change.target === words)) {
        if (isNearBottomRef.current) smoothScrollToBottom()
        return
      }
      const grown = (head?.offsetHeight ?? 0) - headHeight
      headHeight += grown
      if (isNearBottomRef.current) el.scrollTop = el.scrollHeight
      else if (el.scrollTop > 0) el.scrollTop += grown
    })
    observer.observe(el)
    if (head) observer.observe(head)
    if (words) observer.observe(words)
    return () => observer.disconnect()
  }, [sessionId, smoothScrollToBottom]) // the messages are only on the page while a conversation is

  // Hard snap used when the user sends a message: re-arm bottom-following,
  // cancel any momentum animation, and jump once the new messages are in
  // the DOM.
  const snapToBottom = useCallback(() => {
    isNearBottomRef.current = true
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    requestAnimationFrame(() => {
      const el = scrollContainerRef.current
      if (el) el.scrollTop = el.scrollHeight
    })
  }, [])

  return { scrollContainerRef, headRef, handleScroll, snapToBottom }
}
