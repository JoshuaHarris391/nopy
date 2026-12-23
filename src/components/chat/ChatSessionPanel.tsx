import { useCallback, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { ChatSessionList } from './ChatSessionList'
import { useSettingsStore } from '../../stores/settingsStore'
import { useFold } from '../../hooks/useFold'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { keepTabInside } from '../../utils/keepTabInside'
import type { ChatSessionMeta } from '../../types/chat'

/** The question about deleting is drawn over the page, but is part of this list. */
const inDialogOnTop = (target: EventTarget | null) => target instanceof Element && !!target.closest('[aria-modal="true"]')

/**
 * The conversation list beside the page, and the strip that folds it away. In
 * a narrow window it opens over the page instead, next to the strip: Escape, a
 * press outside it and choosing a conversation close it, Tab stays inside it,
 * and focus goes back to the strip.
 *
 * Folded, it is not on the page at all, so neither Tab nor a screen reader
 * finds conversations nobody can see.
 */
export function ChatSessionPanel({
  sessions,
  activeSessionId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  generatingTitleId,
}: {
  sessions: ChatSessionMeta[]
  activeSessionId: string | null
  onSelect: (id: string) => void
  /** Absent without a provider: a new conversation could not be used. */
  onCreate?: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  generatingTitleId: string | null
}) {
  const { folded, setFolded, narrow } = useFold(
    useSettingsStore((s) => s.sessionPanelCollapsed),
    useSettingsStore((s) => s.setSessionPanelCollapsed),
  )
  const overPage = narrow && !folded
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    toggleRef.current?.focus()
    setFolded(true)
  }, [setFolded])

  // The list opens with focus on the conversation that is showing.
  useLayoutEffect(() => {
    if (!overPage) return
    const panel = panelRef.current
    ;(panel?.querySelector<HTMLElement>('[aria-current="true"]') ?? panel?.querySelector('button') ?? panel)?.focus()
  }, [overPage])

  useLayoutEffect(() => {
    if (!overPage) return
    const onPressOutside = (e: PointerEvent) => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || toggleRef.current?.contains(target) || inDialogOnTop(target)) return
      close()
    }
    document.addEventListener('pointerdown', onPressOutside, true)
    return () => document.removeEventListener('pointerdown', onPressOutside, true)
  }, [overPage, close])

  useKeyboardShortcut('escape', close, overPage)

  const handleTab = (e: KeyboardEvent<HTMLElement>) => {
    // React passes on keys from the question on top, which holds Tab itself.
    if (!inDialogOnTop(e.target)) keepTabInside(e)
  }

  const label = folded ? 'Show conversations' : 'Hide conversations'
  const toggle = (
    <button
      ref={toggleRef}
      type="button"
      className="chat-list-toggle nopy-focus"
      onClick={() => (overPage ? close() : setFolded(!folded))}
      aria-expanded={!folded}
      aria-label={label}
      title={label}
    >
      {folded ? <PanelLeftOpen size={14} strokeWidth={1.5} /> : <PanelLeftClose size={14} strokeWidth={1.5} />}
    </button>
  )
  const list = !folded && (
    <div
      ref={panelRef}
      className={overPage ? 'chat-list chat-list--over' : 'chat-list'}
      role={overPage ? 'dialog' : 'region'}
      aria-label="Conversations"
      tabIndex={-1}
      onKeyDown={overPage ? handleTab : undefined}
    >
      <ChatSessionList
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelect={(id) => { if (overPage) close(); onSelect(id) }}
        onCreate={onCreate && (() => { if (overPage) close(); onCreate() })}
        onRename={onRename}
        onDelete={onDelete}
        generatingTitleId={generatingTitleId}
      />
    </div>
  )

  // Beside the page the strip is on the list's far side. Over it, the strip
  // stays where it is and the list opens next to it, so neither covers the other.
  return narrow ? <>{toggle}{list}</> : <>{list}{toggle}</>
}
