import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'

/**
 * A conversation's name while it is being changed. Enter and a press elsewhere
 * save, and Escape does not. Give it the font of the name it stands in for.
 */
export function RenameField({ title, onSave, onClose, style }: {
  title: string
  onSave: (title: string) => void
  /** The field is done. `byKeyboard` when Enter or Escape ended it, so focus has nowhere to go yet. */
  onClose: (byKeyboard: boolean) => void
  style?: CSSProperties
}) {
  /** The name the field opened with. */
  const [from] = useState(title)
  const [value, setValue] = useState(title)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  const save = () => {
    const name = value.trim()
    // A generated name can arrive while the field is open. Only what the
    // writer changed replaces it.
    if (name && name !== from) onSave(name)
  }

  const handleFieldKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    // Focus is about to move to the row's button, which would otherwise
    // receive the same Enter and open the conversation.
    e.preventDefault()
    // Escape ends the renaming and nothing else.
    e.stopPropagation()
    if (e.key === 'Enter') save()
    onClose(true)
  }

  return (
    <input
      ref={inputRef}
      value={value}
      aria-label="Conversation title"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => { save(); onClose(false) }}
      onKeyDown={handleFieldKeyDown}
      style={{
        color: 'var(--ink)', background: 'var(--parchment)', border: '1px solid var(--sage)',
        borderRadius: 'var(--radius-sm)', padding: '2px 6px', outline: 'none',
        // Grow outwards by the border and padding, so nothing around it moves.
        display: 'block', width: 'calc(100% + 14px)', margin: '-3px -7px',
        ...style,
      }}
    />
  )
}
