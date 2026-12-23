import { memo, type Ref } from 'react'
import { Button } from '../ui/Button'
import { NoAnswer, ChatMessage } from './ChatMessage'
import { useShownRow } from './useShownRow'
import { needsReply } from '../../stores/chatStore'
import { isOpeningByNopy } from '../../services/conversationLinks'
import { timeInWords } from '../../utils/dayInWords'
import type { ChatSession } from '../../types/chat'

/**
 * What has been said. The opening message nopy writes about an entry is left
 * out, because the line under the title says the same. It is only not shown:
 * it is saved, counted and sent like any other.
 */
export function ChatMessageList({ session, ready, onRetry, lastRef }: {
  session: ChatSession
  ready: boolean
  onRetry: () => void
  /** The last message. */
  lastRef: Ref<HTMLDivElement>
}) {
  const messages = isOpeningByNopy(session) ? session.messages.slice(1) : session.messages
  const { shownRow, rowProps } = useShownRow()

  return (
    <>
      {/* Pointing at a message redraws this list, but no message: ChatMessage is memoised. */}
      {messages.map((message) => (
        <div key={message.id} ref={message === messages.at(-1) ? lastRef : undefined} className="message" {...rowProps(message.id)}>
          <ChatMessage message={message} answered={message !== messages.at(-1)} />
          <MessageTime timestamp={message.timestamp} shown={shownRow === message.id} />
        </div>
      ))}
      {ready && needsReply(session) && (
        <div className="message" style={{ padding: '0 24px' }}>
          {!session.messages.at(-1)?.unfinished && <div style={{ marginBottom: 12 }}><NoAnswer /></div>}
          <Button variant="secondary" className="nopy-focus" onClick={onRetry}>Try again</Button>
        </div>
      )}
    </>
  )
}

/** Seen only while its message is pointed at. Screen readers can always read it. */
const MessageTime = memo(function MessageTime({ timestamp, shown }: { timestamp: string; shown: boolean }) {
  return (
    <time dateTime={timestamp} className="message-time" style={{ opacity: shown ? 1 : 0 }}>
      {timeInWords(timestamp)}
    </time>
  )
})
