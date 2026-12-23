import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import { SortableCard, type CardActions } from './ContextCard'
import { CARD_GRID } from './cardGrid'
import type { ResolvedContextItem } from '../../types/context'

interface ContextShelfProps {
  /** What is read, in order. */
  items: ResolvedContextItem[]
  /** Ids of those the prompt has no room for. */
  leftOut: Set<string>
  actions: CardActions
}

/**
 * "Reads": the cards the companion reads, in order. Drop a card here to have it
 * read, drag one out to stop, or drag along to change the order. Rendered
 * inside ContextView's DndContext.
 */
export function ContextShelf({ items, leftOut, actions }: ContextShelfProps) {
  const { setNodeRef, isOver } = useDroppable({ id: 'shelf' })

  return (
    <div ref={setNodeRef} style={{ ...CARD_GRID, minHeight: 92, background: isOver ? 'rgba(91, 127, 94, 0.08)' : 'transparent', transition: 'background var(--transition-fast)' }}>
      <SortableContext id="shelf" items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
        {items.map((item, i) => (
          <SortableCard key={item.id} item={item} place={i + 1} last={i === items.length - 1} leftOut={leftOut.has(item.id)} actions={actions} />
        ))}
      </SortableContext>
      {items.length === 0 && (
        <div
          className="flex items-center justify-center text-center"
          style={{
            gridColumn: '1 / -1', padding: '16px 24px',
            border: '1.5px dashed var(--stone)', borderRadius: 'var(--radius-surface)', background: 'var(--warm-cream)',
            fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: isOver ? 'var(--forest-text)' : 'var(--sage-text)',
          }}
        >
          {isOver ? 'Drop it here to have it read' : 'Nothing is read. Drag a card here, or press “Read this” on one.'}
        </div>
      )}
    </div>
  )
}
