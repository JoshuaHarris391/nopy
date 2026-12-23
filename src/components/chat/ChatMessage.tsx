import { memo, useState, type CSSProperties } from 'react'
import { renderMarkdown } from '../../utils/renderMarkdown'
import { ArrivingWords } from './ArrivingWords'
import type { ChatMessage as ChatMessageType } from '../../types/chat'

interface ChatMessageProps {
  message: ChatMessageType
  /** Something was said after it, so its words are all there at once. */
  answered?: boolean
}

const remark: CSSProperties = { fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', lineHeight: 1.5, color: 'var(--sage-text)' }

/** Said where a reply should have been. It must make sense on a page with nothing else on it. */
export function NoAnswer() {
  return <p style={remark}>The companion didn’t answer.</p>
}

/** The words of one message. Memoised, because reading the Markdown of a long conversation again is slow. */
export const ChatMessage = memo(function ChatMessage({ message, answered = false }: ChatMessageProps) {
  // A reply that was arriving when it came on the page is written out there.
  // Any other is simply there.
  const [arrives] = useState(!!message.streaming)
  const noWords = !message.content.trim()

  return (
    <div className={message.role === 'assistant' ? 'companion-words' : 'writer-words'}>
      {!(message.unfinished && noWords) && (
        <div className="chat-message-content">
          {arrives
            ? <ArrivingWords text={message.content} ended={!message.streaming} atOnce={answered || !!message.unfinished} />
            : <span dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }} />}
        </div>
      )}
      {message.unfinished && (
        <div style={{ marginTop: noWords ? 0 : 10 }}>
          {noWords && <NoAnswer />}
          <p style={{ ...remark, color: message.error ? 'var(--coral-text)' : 'var(--sage-text)' }}>
            {message.error
              // Already said by the line above.
              ? noWords ? message.error.replace(/^The reply didn’t arrive\. /, '') : message.error
              : !noWords && 'This reply was cut short.'}
          </p>
        </div>
      )}
    </div>
  )
})
