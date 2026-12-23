import { useRef, useEffect, useLayoutEffect, type RefObject } from 'react'
import { ArrowUp } from 'lucide-react'

interface ChatInputProps {
  inputRef: RefObject<HTMLTextAreaElement | null>
  /** Opening this conversation puts the cursor in the box. Without one, that is up to the page. */
  conversationId?: string
  value: string
  onChange: (value: string) => void
  /** Called with the words to send. The caller clears `value`. */
  onSend: (content: string) => void
  disabled?: boolean
}

/** The box a message is written in: at the foot of a conversation, and first on the page of them. */
export function ChatInput({ inputRef: textareaRef, conversationId, value, onChange, onSend, disabled }: ChatInputProps) {
  const handleSend = () => {
    const trimmed = value.trim()
    if (trimmed && !disabled) onSend(trimmed)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const paperRef = useRef<HTMLDivElement>(null)
  // As tall as its words, whether they were typed or were waiting here. The
  // paper keeps its height while the words are measured: if it shrank, the
  // conversation above would grow for a moment and lose its place.
  useLayoutEffect(() => {
    const el = textareaRef.current
    const paper = paperRef.current
    if (!el || !paper) return
    paper.style.height = `${paper.offsetHeight}px`
    el.style.height = '0'
    el.style.height = `${el.scrollHeight}px`
    paper.style.height = ''
  }, [value, textareaRef])

  // Opening a conversation puts the cursor here. So does the end of a reply,
  // unless the writer has gone to something else on the page meanwhile.
  const focusedFor = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (disabled || !conversationId) return
    const free = [document.body, textareaRef.current].includes(document.activeElement as HTMLElement)
    if (free || focusedFor.current !== conversationId) textareaRef.current?.focus()
    focusedFor.current = conversationId
  }, [disabled, conversationId, textareaRef])

  const hasText = value.trim().length > 0

  return (
    <div ref={paperRef} className="message-box">
      <textarea
        ref={textareaRef}
        aria-label="Your message"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Share what's on your mind..."
        disabled={disabled}
        rows={1}
      />
      <button onClick={handleSend} aria-label="Send" disabled={disabled || !hasText} className="message-send nopy-focus">
        <ArrowUp size={18} strokeWidth={2} />
      </button>
    </div>
  )
}
