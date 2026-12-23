import type { ReactNode } from 'react'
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
              <button
                type="button"
                onClick={onRetry}
                className="nopy-focus cursor-pointer"
                style={{
                  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 500,
                  marginTop: 12, padding: '6px 14px', borderRadius: 'var(--radius-sm)',
                  background: 'transparent', color: 'var(--forest-text)', border: '1px solid var(--stone)',
                }}
              >
                Try again
              </button>
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>
    </div>
  )
}
