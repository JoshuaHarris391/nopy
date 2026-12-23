import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Target, List, FileText, Trash2 } from 'lucide-react'
import { CARD_HEIGHT } from './cardGrid'
import type { ResolvedContextItem, ContextItemKind } from '../../types/context'

const KIND_ICON: Record<ContextItemKind, React.ElementType> = {
  profile: Target,
  index: List,
  note: FileText,
}

const lines = (count: number): React.CSSProperties => ({
  display: '-webkit-box', WebkitLineClamp: count, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
})

export interface CardActions {
  onOpen: (id: string) => void
  onRead: (id: string) => void
  onStopReading: (id: string) => void
  /** Along the reading order: -1 is earlier, 1 is later. */
  onMove: (id: string, by: -1 | 1) => void
  onDelete: (id: string) => void
}

interface ContextCardProps {
  item: ResolvedContextItem
  /** Its place in the reading order, from 1. Omit for a card that is not read. */
  place?: number
  /** It is the last one read. */
  last?: boolean
  /** It is chosen, and the prompt has no room for it. */
  leftOut?: boolean
  /** Omit for the copy that follows the pointer during a drag. */
  actions?: CardActions
}

/** One thing the companion can read. Notes open for editing, the other two for reading. */
export function ContextCard({ item, place, last = false, leftOut = false, actions }: ContextCardProps) {
  const Icon = KIND_ICON[item.kind]
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const read = place !== undefined
  const size = `About ${item.tokenEstimate.toLocaleString()} tokens`
  const open = item.available && actions ? () => actions.onOpen(item.id) : undefined

  return (
    <div
      data-card={item.id}
      className="flex flex-col"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={open}
      style={{
        height: CARD_HEIGHT, padding: 14, overflow: 'hidden',
        background: 'var(--parchment)',
        borderStyle: 'solid',
        borderWidth: read ? '1px 1px 1px 3px' : 1,
        borderColor: read ? 'var(--forest)' : hovered && open ? 'var(--sage)' : 'var(--stone)',
        borderRadius: 'var(--radius-surface)',
        cursor: open ? 'pointer' : 'default',
        boxShadow: !actions ? '0 14px 30px var(--shadow-warm-deep)' : hovered && open ? '0 6px 22px var(--shadow-warm-hover)' : '0 2px 8px var(--shadow-warm)',
        transition: 'box-shadow var(--transition-gentle), border-color var(--transition-gentle)',
      }}
    >
      <div className="flex items-center" style={{ gap: 8, height: 24, marginBottom: 6, flexShrink: 0 }}>
        {read && (
          <span
            className="flex items-center justify-center"
            style={{
              minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9,
              background: 'var(--forest)', color: 'var(--on-accent)',
              fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', fontWeight: 600,
            }}
          >
            {place}
          </span>
        )}
        <Icon size={16} strokeWidth={1.6} style={{ color: 'var(--forest)', flexShrink: 0 }} />
        {!read && item.editable && actions && (
          <button
            type="button"
            aria-label={`Delete ${item.title}`}
            title="Delete note"
            className="nopy-focus flex items-center justify-center cursor-pointer"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); actions.onDelete(item.id) }}
            style={{ marginLeft: 'auto', width: 24, height: 24, border: 'none', background: 'transparent', color: 'var(--icon-muted)', borderRadius: 'var(--radius-sm)' }}
          >
            <Trash2 size={14} strokeWidth={1.8} />
          </button>
        )}
      </div>

      <div
        title={item.title}
        style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-ui)', fontWeight: 500, color: 'var(--ink)', lineHeight: 1.3, marginBottom: 4, flexShrink: 0 }}
      >
        {open ? (
          // The click goes on to the card, which opens it. The button is for the keyboard.
          <button
            type="button"
            data-control="open"
            className="nopy-focus"
            style={{ display: 'block', width: '100%', font: 'inherit', lineHeight: 'inherit', color: 'inherit', textAlign: 'left', padding: 0, border: 'none', background: 'none', cursor: 'pointer', outlineOffset: 1 }}
          >
            <span style={lines(2)}>{item.title}</span>
          </button>
        ) : (
          <span style={lines(2)}>{item.title}</span>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', fontFamily: 'var(--font-body)', fontSize: 'var(--text-label)', color: 'var(--manuscript)', lineHeight: 1.5 }}>
        <div style={lines(3)}>
          {item.available ? item.description || 'Empty note' : <NothingYet item={item} />}
        </div>
      </div>

      {item.available && (
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', lineHeight: 1.5, height: 18, flexShrink: 0, whiteSpace: 'nowrap' }}>
          {leftOut && <span style={{ color: 'var(--coral-text)', fontWeight: 500 }}>Left out </span>}
          <span style={{ color: 'var(--sage-text)', opacity: hovered || focused ? 1 : 0, transition: 'opacity var(--transition-fast)' }}>{size}</span>
        </div>
      )}

      {actions && (
        <div className="flex items-center" style={{ gap: 4, marginTop: 8, flexShrink: 0 }}>
          {read && (
            <>
              <MoveButton control="earlier" label="Move earlier" title={item.title} off={place === 1} onClick={() => actions.onMove(item.id, -1)}>
                <ChevronLeft size={16} strokeWidth={1.8} />
              </MoveButton>
              <MoveButton control="later" label="Move later" title={item.title} off={last} onClick={() => actions.onMove(item.id, 1)}>
                <ChevronRight size={16} strokeWidth={1.8} />
              </MoveButton>
            </>
          )}
          <button
            type="button"
            data-control="toggle"
            className="nopy-focus"
            aria-label={`${read ? 'Stop reading' : 'Read this'}: ${item.title}`}
            aria-disabled={!read && !item.available}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              if (read) actions.onStopReading(item.id)
              else if (item.available) actions.onRead(item.id)
            }}
            style={{
              marginLeft: 'auto', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', fontWeight: 500, whiteSpace: 'nowrap',
              padding: '3px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--stone)',
              background: 'var(--warm-cream)', color: 'var(--forest-text)',
              ...(!read && !item.available ? { opacity: 0.6, cursor: 'default' } : { cursor: 'pointer' }),
            }}
          >
            {read ? 'Stop reading' : 'Read this'}
          </button>
        </div>
      )}
    </div>
  )
}

interface MoveButtonProps {
  control: 'earlier' | 'later'
  label: string
  title: string
  /** It is at that end already. The button stays focusable, so moving a card to the end does not lose focus. */
  off: boolean
  onClick: () => void
  children: React.ReactNode
}

function MoveButton({ control, label, title, off, onClick, children }: MoveButtonProps) {
  return (
    <button
      type="button"
      data-control={control}
      className="nopy-focus flex items-center justify-center"
      aria-label={`${label}: ${title}`}
      title={label}
      aria-disabled={off}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); if (!off) onClick() }}
      style={{
        width: 26, height: 26, padding: 0, border: 'none', background: 'transparent', borderRadius: 'var(--radius-sm)',
        color: 'var(--icon-muted)', opacity: off ? 0.35 : 1, cursor: off ? 'default' : 'pointer',
      }}
    >
      {children}
    </button>
  )
}

/** Why the profile or the recent entries hold nothing, and where to change that. */
function NothingYet({ item }: { item: ResolvedContextItem }) {
  const [to, label] = item.kind === 'profile' ? ['/profile', 'Go to Profile'] : ['/insights', 'Go to Insights']
  return (
    <>
      {item.description}{' '}
      <Link
        to={to}
        className="nopy-focus"
        onPointerDown={(e) => e.stopPropagation()}
        style={{ color: 'var(--bark-text)', textDecoration: 'underline' }}
      >
        {label}
      </Link>
    </>
  )
}

/**
 * A card that can be dragged between "Reads" and "Not read", and along "Reads".
 * Only a mouse or a finger drags. dnd-kit's own keyboard dragging is left out:
 * it takes Enter and Space from the buttons on the card, which do the same work.
 */
export function SortableCard(props: ContextCardProps) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.item.id })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        touchAction: 'none',
        cursor: 'grab',
      }}
    >
      <ContextCard {...props} />
    </div>
  )
}
