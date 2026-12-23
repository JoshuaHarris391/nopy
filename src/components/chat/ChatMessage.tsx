import { memo, type CSSProperties } from 'react'
import { renderMarkdown } from '../../utils/renderMarkdown'
import type { ChatMessage as ChatMessageType } from '../../types/chat'

interface ChatMessageProps {
  message: ChatMessageType
}

const remark: CSSProperties = { fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', lineHeight: 1.5, color: 'var(--sage-text)' }

/** Said where a reply should have been. It must make sense on a page with nothing else on it. */
export function NoAnswer() {
  return <p style={remark}>The companion didn’t answer.</p>
}

/** The words of one message. Memoised, because reading the Markdown of a long conversation again is slow. */
export const ChatMessage = memo(function ChatMessage({ message }: ChatMessageProps) {
  const noWords = !message.content.trim()

  return (
    <div className={message.role === 'assistant' ? 'companion-words' : 'writer-words'}>
      {!(message.unfinished && noWords) && (
        <div className="chat-message-content">
          {message.streaming && noWords
            ? <TypingDots />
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

function TypingDots() {
  return (
    <span className="inline-flex gap-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="rounded-full inline-block"
          style={{
            width: 6,
            height: 6,
            background: 'var(--forest)',
            animation: `typing 1.5s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
    </span>
  )
}
