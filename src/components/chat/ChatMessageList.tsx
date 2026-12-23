import { Button } from '../ui/Button'
import { PageBody } from '../ui/PageBody'
import { ChatMessage } from './ChatMessage'
import { needsReply } from '../../stores/chatStore'
import type { ChatSession } from '../../types/chat'

/**
 * Scrollable chat body: the messages of the open conversation, and nothing
 * until it has opened.
 * Scroll refs/handlers are owned by the parent's useChatScroll so send
 * actions can snap the same container.
 */
export function ChatMessageList({
  session,
  ready,
  onRetry,
  scrollContainerRef,
  onScroll,
  messagesEndRef,
}: {
  session: ChatSession | null
  ready: boolean
  onRetry: () => void
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  onScroll: () => void
  messagesEndRef: React.RefObject<HTMLDivElement | null>
}) {
  return (
    <PageBody width="reading" scrollRef={scrollContainerRef} onScroll={onScroll}>
      {session && (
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
    </PageBody>
  )
}
