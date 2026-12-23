import { ALargeSmall, MessageCircle } from 'lucide-react'
import { Button } from '../ui/Button'
import { Popover } from '../ui/Popover'
import { TEXT_SIZES } from '../../types/settings'

interface EditorToolbarProps {
  textSize: number
  onTextSizeChange: (size: number) => void
  /** A panel opened over the page, or closed. */
  onPanelChange: (open: boolean) => void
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

/** The foot of an entry: how large the text is, and the way to the companion. */
export function EditorToolbar({
  textSize,
  onTextSizeChange,
  onPanelChange,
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
      <Popover
        label="Text size"
        clearOfWriting
        onOpenChange={onPanelChange}
        style={{ padding: 8 }}
        trigger={(button) => (
          <button
            {...button}
            type="button"
            className="nopy-focus flex items-center gap-1.5 cursor-pointer"
            style={{
              fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)',
              background: 'transparent', border: 'none', padding: '8px 0', borderRadius: 'var(--radius-sm)',
              transition: 'color var(--transition-fast)',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--forest-text)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--sage-text)')}
          >
            <ALargeSmall size={17} strokeWidth={1.6} />
            Text size
          </button>
        )}
      >
        {() => <TextSizes value={textSize} onChange={onTextSizeChange} />}
      </Popover>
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

/**
 * The five sizes, each letter in its own size. Real radio buttons lie unseen
 * over the letters, so the arrow keys change the size as they do anywhere.
 */
function TextSizes({ value, onChange }: { value: number; onChange: (size: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Text size" className="flex">
      {TEXT_SIZES.map((size) => {
        const chosen = size === value
        return (
          <label
            key={size}
            title={String(size)}
            className="relative flex items-center justify-center cursor-pointer"
            style={{
              width: 44, height: 44, borderRadius: 'var(--radius-sm)',
              fontFamily: 'var(--font-body)', fontSize: size, lineHeight: 1,
              color: chosen ? 'var(--ink)' : 'var(--sage-text)',
              background: chosen ? 'color-mix(in srgb, var(--sage) 20%, transparent)' : 'transparent',
              transition: 'background var(--transition-fast)',
            }}
          >
            <span aria-hidden>A</span>
            <input
              type="radio"
              name="text-size"
              aria-label={String(size)}
              checked={chosen}
              onChange={() => onChange(size)}
              tabIndex={chosen ? 0 : -1}
              data-first-focus={chosen || undefined}
              className="nopy-focus absolute inset-0 cursor-pointer"
              style={{ appearance: 'none', margin: 0, borderRadius: 'var(--radius-sm)', outlineOffset: -2 }}
            />
          </label>
        )
      })}
    </div>
  )
}
