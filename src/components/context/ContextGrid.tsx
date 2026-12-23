import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { SortableCard, ContextCard, type CardActions } from './ContextCard'
import { CARD_GRID, CARD_HEIGHT, NEW_NOTE } from './cardGrid'
import type { ResolvedContextItem } from '../../types/context'

interface ContextGridProps {
  /** Cards that can be dragged into "Reads". */
  draggable: ResolvedContextItem[]
  /** Cards with nothing in them yet, which cannot. */
  staticItems: ResolvedContextItem[]
  onNewNote: () => void
  actions: CardActions
}

/** "Not read": everything else, and the way to start a note. Rendered inside ContextView's DndContext. */
export function ContextGrid({ draggable, staticItems, onNewNote, actions }: ContextGridProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'grid' })

  return (
    <div ref={setNodeRef} style={{ ...CARD_GRID, background: isOver ? 'rgba(91, 127, 94, 0.06)' : 'transparent', transition: 'background var(--transition-fast)' }}>
      <NewNoteTile onClick={onNewNote} />
      <SortableContext id="grid" items={draggable.map((i) => i.id)} strategy={rectSortingStrategy}>
        {draggable.map((item) => <SortableCard key={item.id} item={item} actions={actions} />)}
      </SortableContext>
      {staticItems.map((item) => <ContextCard key={item.id} item={item} actions={actions} />)}
    </div>
  )
}

function NewNoteTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      data-card={NEW_NOTE}
      data-control="open"
      onClick={onClick}
      className="nopy-focus flex flex-col items-center justify-center cursor-pointer"
      style={{
        height: CARD_HEIGHT, gap: 8,
        background: 'transparent',
        border: '1.5px dashed var(--stone)',
        borderRadius: 'var(--radius-surface)',
        color: 'var(--sage-text)',
        transition: 'all var(--transition-gentle)',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--forest)'; e.currentTarget.style.color = 'var(--forest-text)' }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--stone)'; e.currentTarget.style.color = 'var(--sage-text)' }}
    >
      <Plus size={22} strokeWidth={1.8} />
      <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 500 }}>New note</span>
    </button>
  )
}
