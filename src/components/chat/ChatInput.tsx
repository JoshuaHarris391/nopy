import { useState, useRef, useEffect, useLayoutEffect, type RefObject } from 'react'
import { ArrowUp } from 'lucide-react'

interface ChatInputProps {
  inputRef: RefObject<HTMLTextAreaElement | null>
  conversationId: string
  value: string
  onChange: (value: string) => void
  /** Called with the words to send. The caller clears `value`. */
  onSend: (content: string) => void
  disabled?: boolean
}

export function ChatInput({ inputRef: textareaRef, conversationId, value, onChange, onSend, disabled }: ChatInputProps) {
  const [focused, setFocused] = useState(false)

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

  // As tall as its words, whether they were typed or were waiting here.
  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    // Measure desired height without visible reflow:
    // overflow hidden prevents the container from shifting during measurement
    el.style.overflow = 'hidden'
    el.style.height = '0'
    el.style.height = `${Math.max(el.scrollHeight, 60)}px`
    el.style.overflow = ''
  }, [value, textareaRef])

  // Opening a conversation puts the cursor here. So does the end of a reply,
  // unless the writer has gone to something else on the page meanwhile.
  const focusedFor = useRef<string | null>(null)
  useEffect(() => {
    if (disabled) return
    const free = [document.body, textareaRef.current].includes(document.activeElement as HTMLElement)
    if (free || focusedFor.current !== conversationId) textareaRef.current?.focus()
    focusedFor.current = conversationId
  }, [disabled, conversationId, textareaRef])

  const hasText = value.trim().length > 0

  return (
    <div
      style={{
        marginTop: 0,
        paddingBottom: 16,
        position: 'relative',
        borderTop: focused ? '2px solid var(--forest)' : '2px solid var(--stone)',
        transition: 'border-color 200ms ease-out',
        paddingTop: 16,
      }}
    >
      <textarea
        ref={textareaRef}
        aria-label="Your message"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Share what's on your mind..."
        disabled={disabled}
        rows={1}
        style={{
          width: '100%',
          border: 'none',
          background: 'transparent',
          fontFamily: 'var(--font-body)',
          fontSize: 'var(--text-body)',
          lineHeight: 1.8,
          color: 'var(--ink)',
          outline: 'none',
          resize: 'none',
          minHeight: 60,
          // A long message scrolls, so the conversation stays in view above it.
          maxHeight: '30vh',
          paddingRight: 40,
          caretColor: 'var(--forest)',
        }}
      />
      <button
        onClick={handleSend}
        aria-label="Send"
        disabled={disabled || !hasText}
        className="flex items-center justify-center cursor-pointer"
        style={{
          position: 'absolute',
          bottom: 20,
          right: 0,
          width: 30,
          height: 30,
          borderRadius: '50%',
          background: 'transparent',
          border: 'none',
          color: 'var(--forest)',
          opacity: hasText && !disabled ? 1 : 0,
          transition: 'opacity 200ms ease-out',
          pointerEvents: hasText && !disabled ? 'auto' : 'none',
        }}
      >
        <ArrowUp size={18} strokeWidth={2} />
      </button>
    </div>
  )
}
