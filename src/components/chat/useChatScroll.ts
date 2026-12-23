import { useCallback, useLayoutEffect, useRef } from 'react'
import { ConversationScroll } from './conversationScroll'
import type { ChatSession } from '../../types/chat'

/** Ties ConversationScroll, which decides where the page is, to the conversation that is open. */
export function useChatScroll(session: ChatSession | null) {
  const sessionId = session?.id
  /** What scrolls with the messages above the first of them. */
  const headRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const lastMessageRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<ConversationScroll | null>(null)

  useLayoutEffect(() => {
    const view = scrollContainerRef.current
    if (!sessionId || !view) return
    const scroll = scrollRef.current = new ConversationScroll(view, headRef.current, () => lastMessageRef.current)
    scroll.open()
    const stopListening = scroll.listen()
    // By the height of the page and not the store: words appear later than they arrive.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => scroll.resized())
    for (const element of [view, headRef.current, view.firstElementChild]) if (element) observer?.observe(element)
    return () => {
      observer?.disconnect()
      stopListening()
      scroll.stop()
      scrollRef.current = null
    }
  }, [sessionId])

  const handleScroll = useCallback(() => scrollRef.current?.scrolled(), [])

  const snapToBottom = useCallback(() => {
    // Once the new messages are on the page.
    requestAnimationFrame(() => scrollRef.current?.replyBegins())
  }, [])

  return { scrollContainerRef, headRef, lastMessageRef, handleScroll, snapToBottom }
}
