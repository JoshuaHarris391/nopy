import { useState, type CSSProperties, type ReactNode } from 'react'
import { Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Popover } from '../ui/Popover'

/**
 * What can be done with a conversation: rename it, or delete it after a
 * question. The page it is on does the renaming and the deleting.
 */
export function ConversationMenu({ title, about, shown = true, style, onOpenChange, onRename, onDelete }: {
  title: string
  /** Facts about the conversation, above what can be done with it. */
  about?: ReactNode
  /** False hides the button from sight. The keyboard and screen readers still reach it. */
  shown?: boolean
  /** For the button. */
  style?: CSSProperties
  onOpenChange?: (open: boolean) => void
  /** Show a RenameField in the place of the name. */
  onRename: () => void
  onDelete: () => void
}) {
  const [asking, setAsking] = useState(false)
  const name = `Options for ${title}`

  return (
    <>
      <Popover
        label={name}
        align="end"
        onOpenChange={onOpenChange}
        style={{ width: 176, padding: '6px 0' }}
        trigger={(button) => (
          <button
            {...button}
            type="button"
            aria-label={name}
            title="Options"
            className="nopy-focus flex items-center justify-center cursor-pointer"
            style={{
              width: 32, height: 32, padding: 0, borderRadius: 'var(--radius-sm)', outlineOffset: -2,
              background: 'transparent', border: 'none', color: 'var(--sage)', opacity: shown ? 1 : 0, ...style,
            }}
          >
            <Ellipsis size={16} strokeWidth={1.8} />
          </button>
        )}
      >
        {(close) => (
          <>
            {about && (
              <div style={{ padding: '6px 16px 8px', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', lineHeight: 1.6, color: 'var(--sage-text)' }}>
                {about}
              </div>
            )}
            <MenuItem first onClick={() => { close(); onRename() }}>
              <Pencil size={15} strokeWidth={1.8} />
              Rename
            </MenuItem>
            <MenuItem color="var(--coral-text)" onClick={() => { close(); setAsking(true) }}>
              <Trash2 size={15} strokeWidth={1.8} />
              Delete
            </MenuItem>
          </>
        )}
      </Popover>
      <ConfirmDialog
        open={asking}
        title="Delete this conversation?"
        body={`“${title}” will be removed permanently. This cannot be undone.`}
        onConfirm={() => { setAsking(false); onDelete() }}
        onCancel={() => setAsking(false)}
      />
    </>
  )
}

function MenuItem({ first, color = 'var(--ink)', onClick, children }: {
  first?: boolean
  color?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      data-first-focus={first || undefined}
      className="nopy-focus flex items-center w-full cursor-pointer"
      style={{
        gap: 10, padding: '7px 16px', background: 'transparent', border: 'none', color,
        fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', textAlign: 'left', outlineOffset: -2,
        transition: 'background var(--transition-fast)',
      }}
      onClick={onClick}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--warm-cream)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
    >
      {children}
    </button>
  )
}
