import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Link } from 'react-router-dom'
import { Target, List, FileText, Trash2 } from 'lucide-react'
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
  onDelete: (id: string) => void
}

interface ContextCardProps {
  item: ResolvedContextItem
  /** Its place in the reading order, from 1. Omit for a card that is not read. */
  place?: number
  /** It is chosen, and the prompt has no room for it. */
  leftOut?: boolean
  /** Omit for the copy that follows the pointer during a drag. */
  actions?: CardActions
}

/** One thing the companion can read. Notes open for editing, the other two for reading. */
export function ContextCard({ item, place, leftOut = false, actions }: ContextCardProps) {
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
        border: `1px solid ${read ? 'var(--forest)' : hovered && open ? 'var(--sage)' : 'var(--stone)'}`,
        borderLeftWidth: read ? 3 : 1,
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
        <span style={lines(2)}>{item.title}</span>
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
        <div className="flex items-center justify-end" style={{ marginTop: 8, flexShrink: 0 }}>
          <button
            type="button"
            className="nopy-focus"
            disabled={!read && !item.available}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); if (read) actions.onStopReading(item.id); else actions.onRead(item.id) }}
            style={{
              fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', fontWeight: 500, whiteSpace: 'nowrap',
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

/** A card that can be dragged between "Reads" and "Not read", and along "Reads". */
export function SortableCard(props: ContextCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.item.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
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
