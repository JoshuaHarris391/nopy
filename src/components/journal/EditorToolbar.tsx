import { Minus, Plus, MessageCircle } from 'lucide-react'
import { Button } from '../ui/Button'

const TEXT_SIZES = [14, 16, 18, 20, 22]

interface EditorToolbarProps {
  textSizeIndex: number
  onTextSizeChange: (index: number) => void
  onTalk: () => void
  /** False while nothing is written, so there is nothing to talk about. */
  canTalk: boolean
  /** The entry already has a conversation, which the button goes back to. */
  hasConversation: boolean
  /** Fade in on mount, e.g. after a page turn reveals the live editor under its preview. */
  fadeIn?: boolean
  /** Journal-only mode: no companion button. */
  privateMode?: boolean
}

export function EditorToolbar({
  textSizeIndex,
  onTextSizeChange,
  onTalk,
  canTalk,
  hasConversation,
  fadeIn = false,
  privateMode = false,
}: EditorToolbarProps) {
  return (
    <div
      className="h-full flex justify-between items-center"
      style={{ animation: fadeIn ? 'appIn 700ms ease-out 120ms both' : undefined }}
    >
      <div className="flex items-center gap-4" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onTextSizeChange(Math.max(0, textSizeIndex - 1))}
            disabled={textSizeIndex === 0}
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 22,
              height: 22,
              borderRadius: 'var(--radius-sm)',
              background: 'transparent',
              border: '1px solid var(--stone)',
              color: textSizeIndex === 0 ? 'var(--stone)' : 'var(--sage)',
              transition: 'all var(--transition-gentle)',
              cursor: textSizeIndex === 0 ? 'default' : 'pointer',
              padding: 0,
            }}
            title="Decrease text size"
            aria-label="Decrease text size"
          >
            <Minus size={11} strokeWidth={2} />
          </button>
          <span style={{ minWidth: 18, textAlign: 'center', fontSize: 'var(--text-meta)' }}>
            {TEXT_SIZES[textSizeIndex]}
          </span>
          <button
            onClick={() => onTextSizeChange(Math.min(TEXT_SIZES.length - 1, textSizeIndex + 1))}
            disabled={textSizeIndex === TEXT_SIZES.length - 1}
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 22,
              height: 22,
              borderRadius: 'var(--radius-sm)',
              background: 'transparent',
              border: '1px solid var(--stone)',
              color: textSizeIndex === TEXT_SIZES.length - 1 ? 'var(--stone)' : 'var(--sage)',
              transition: 'all var(--transition-gentle)',
              cursor: textSizeIndex === TEXT_SIZES.length - 1 ? 'default' : 'pointer',
              padding: 0,
            }}
            title="Increase text size"
            aria-label="Increase text size"
          >
            <Plus size={11} strokeWidth={2} />
          </button>
        </div>
      </div>
      {!privateMode && (
        <Button
          variant="secondary"
          onClick={onTalk}
          disabled={!canTalk}
          title={canTalk ? undefined : 'Write something first'}
          className="nopy-focus"
          style={canTalk ? undefined : { opacity: 0.5, cursor: 'default' }}
        >
          <MessageCircle size={13} strokeWidth={1.8} />
          {hasConversation ? 'Continue the conversation' : 'Talk it through'}
        </Button>
      )}
    </div>
  )
}

export { TEXT_SIZES }
