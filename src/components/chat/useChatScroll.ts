import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { ChatSession } from '../../types/chat'

/**
 * Scroll behavior for the chat message area: momentum-scrolls toward the
 * bottom while streaming (as long as the user is near the bottom), stops
 * chasing when they scroll up to read, and snaps hard to the bottom when
 * they send a new message or open another conversation.
 */
export function useChatScroll(session: ChatSession | null) {
  const messages = session?.messages
  const sessionId = session?.id
  /** What scrolls with the messages above the first of them. */
  const headRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isNearBottomRef = useRef(true)
  const rafRef = useRef<number | null>(null)

  // Smooth momentum scroll toward bottom using lerp
  const smoothScrollToBottom = useCallback(() => {
    if (rafRef.current !== null) return // already running
    const el = scrollContainerRef.current
    if (!el) return

    const tick = () => {
      const target = el.scrollHeight - el.clientHeight
      const current = el.scrollTop
      const delta = target - current

      if (Math.abs(delta) < 1) {
        el.scrollTop = target
        rafRef.current = null
        return
      }

      // Lerp with dampening — 12% per frame feels smooth but responsive
      el.scrollTop += delta * 0.12
      rafRef.current = requestAnimationFrame(tick)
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

  // Trigger smooth scroll on message updates if near bottom
  useEffect(() => {
    if (isNearBottomRef.current) {
      smoothScrollToBottom()
    }
  }, [messages, smoothScrollToBottom])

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

  // The message box and the line under it grow and take room from the messages, and a
  // name that arrives can be longer than the line kept for it. Someone reading
  // the end should still see the end, and someone reading further up the same
  // words. (WebKit does not see to that itself, so `overflow-anchor` is off.)
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const head = headRef.current
    let headHeight = head?.offsetHeight ?? 0
    const observer = new ResizeObserver(() => {
      const grown = (head?.offsetHeight ?? 0) - headHeight
      headHeight += grown
      if (isNearBottomRef.current) el.scrollTop = el.scrollHeight
      else if (el.scrollTop > 0) el.scrollTop += grown
    })
    observer.observe(el)
    if (head) observer.observe(head)
    return () => observer.disconnect()
  }, [sessionId]) // the messages are only on the page while a conversation is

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
