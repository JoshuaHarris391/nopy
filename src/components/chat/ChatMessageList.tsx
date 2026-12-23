import type { ReactNode } from 'react'
import { Button } from '../ui/Button'
import { ChatMessage } from './ChatMessage'
import { needsReply } from '../../stores/chatStore'
import type { ChatSession } from '../../types/chat'

/**
 * Scrollable chat body: the message list for the open conversation, or the
 * placeholder when there is none.
 * Scroll refs/handlers are owned by the parent's useChatScroll so send
 * actions can snap the same container.
 */
export function ChatMessageList({
  session,
  ready,
  placeholder,
  onRetry,
  scrollContainerRef,
  onScroll,
  messagesEndRef,
}: {
  session: ChatSession | null
  ready: boolean
  /** Shown when there is no conversation. */
  placeholder: ReactNode
  onRetry: () => void
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  onScroll: () => void
  messagesEndRef: React.RefObject<HTMLDivElement | null>
}) {
  return (
    <div
      ref={scrollContainerRef}
      onScroll={onScroll}
      className="flex-1 overflow-y-auto"
      style={{ padding: '36px 44px 0 44px' }}
    >
      <div style={{ maxWidth: 'var(--content-max)', margin: '0 auto' }}>
        {!session ? placeholder : (
          <>
            {/* Messages */}
            <div className="flex flex-col" style={{ gap: 32 }}>
              {session.messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} />
              ))}
            </div>
            {ready && needsReply(session) && (
              <div style={{ marginTop: 12 }}>
                {!session.messages.at(-1)?.unfinished && (
                  <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--sage-text)', marginBottom: 10 }}>
                    This message got no reply.
                  </p>
                )}
                <Button variant="secondary" className="nopy-focus" onClick={onRetry}>Try again</Button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>
    </div>
  )
}
