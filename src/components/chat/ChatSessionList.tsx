import { useState, useRef, useEffect } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { conversationTitle } from '../../utils/conversationTitle'
import type { ChatSessionMeta } from '../../types/chat'

interface ChatSessionListProps {
  sessions: ChatSessionMeta[]
  activeSessionId: string | null
  onSelect: (id: string) => void
  onCreate?: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  generatingTitleId: string | null
}

const rowActionStyle: React.CSSProperties = {
  width: 24, height: 24, padding: 0, border: 'none', background: 'transparent',
  color: 'var(--sage)', borderRadius: 'var(--radius-sm)', outlineOffset: -2,
}

export function ChatSessionList({ sessions, activeSessionId, onSelect, onCreate, onRename, onDelete, generatingTitleId }: ChatSessionListProps) {
  const activeSessions = sessions.filter((s) => s.status === 'active')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [pendingDelete, setPendingDelete] = useState<ChatSessionMeta | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const newButtonRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLSpanElement>(null)
  const openButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  /** The name the rename field opened with. */
  const renamedFrom = useRef('')
  /** The row to focus once its rename field has closed. */
  const focusAfterRename = useRef<string | null>(null)
  /** The conversation being deleted, and the row to focus once it has gone. */
  const focusAfterDelete = useRef<{ deletedId: string; nextId: string | undefined } | null>(null)

  useEffect(() => {
    if (editingId) {
      inputRef.current?.focus()
    } else if (focusAfterRename.current) {
      openButtonRefs.current.get(focusAfterRename.current)?.focus()
      focusAfterRename.current = null
    }
  }, [editingId])

  // Deleting is asynchronous, so the focused bin disappears a moment after the
  // question closes. Move on from it then, unless the writer already has.
  useEffect(() => {
    const target = focusAfterDelete.current
    if (!target || sessions.some((s) => s.id === target.deletedId)) return
    focusAfterDelete.current = null
    if (document.activeElement !== document.body) return
    const next = target.nextId ? openButtonRefs.current.get(target.nextId) : undefined
    ;(next ?? newButtonRef.current ?? headingRef.current)?.focus()
  }, [sessions])

  const startRename = (session: ChatSessionMeta) => {
    setEditingId(session.id)
    setEditValue(conversationTitle(session.title))
    renamedFrom.current = conversationTitle(session.title)
  }

  const commitRename = (session: ChatSessionMeta) => {
    const title = editValue.trim()
    // A generated name can arrive while the field is open. Only what the
    // writer changed replaces it.
    if (title && title !== renamedFrom.current) onRename(session.id, title)
    setEditingId(null)
  }

  const handleFieldKeyDown = (e: React.KeyboardEvent, session: ChatSessionMeta) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    // Focus is about to move to the row's button, which would otherwise
    // receive the same Enter and open the conversation.
    e.preventDefault()
    // Escape ends the renaming. It must not also close the list it is in.
    e.stopPropagation()
    focusAfterRename.current = session.id
    if (e.key === 'Enter') commitRename(session)
    else setEditingId(null)
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    const at = activeSessions.findIndex((s) => s.id === pendingDelete.id)
    const neighbour = activeSessions[at + 1] ?? activeSessions[at - 1]
    focusAfterDelete.current = { deletedId: pendingDelete.id, nextId: neighbour?.id }
    onDelete(pendingDelete.id)
    setPendingDelete(null)
  }

  return (
    <div
      className="flex flex-col border-r overflow-hidden h-full"
      style={{ width: '100%', background: 'var(--warm-cream)', borderColor: 'var(--stone)' }}
    >
      <div className="flex items-center justify-between border-b flex-shrink-0" style={{ height: 64, padding: '0 24px', borderColor: 'var(--stone)' }}>
        <span ref={headingRef} tabIndex={-1} style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-ui)', fontWeight: 600, color: 'var(--ink)', outline: 'none' }}>
          Conversations
        </span>
        {onCreate && <button
          ref={newButtonRef}
          onClick={onCreate}
          aria-label="New conversation"
          title="New conversation"
          className="nopy-focus flex items-center justify-center cursor-pointer"
          style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: 'transparent', border: 'none', color: 'var(--sage)', transition: 'all var(--transition-gentle)' }}
        >
          <Plus size={16} strokeWidth={2} />
        </button>}
      </div>
      <div className="flex-1 overflow-y-auto">
        {activeSessions.length === 0 ? (
          <div className="text-center" style={{ padding: '20px 24px', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
            No conversations yet
          </div>
        ) : (
          <ul>
            {activeSessions.map((session) => {
              const active = session.id === activeSessionId
              return (
                <li
                  key={session.id}
                  className="flex items-start group"
                  style={{
                    background: active ? 'var(--parchment)' : 'transparent',
                    borderLeft: `3px solid ${active ? 'var(--amber)' : 'transparent'}`,
                    transition: 'all var(--transition-gentle)',
                  }}
                >
                  {editingId === session.id ? (
                    <div className="flex-1" style={{ minWidth: 0, padding: '12px 24px' }}>
                      <input
                        ref={inputRef}
                        value={editValue}
                        aria-label="Conversation title"
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => commitRename(session)}
                        onKeyDown={(e) => handleFieldKeyDown(e, session)}
                        style={{
                          fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', fontWeight: 500, color: 'var(--ink)',
                          background: 'var(--parchment)', border: '1px solid var(--sage)',
                          borderRadius: 'var(--radius-sm)', padding: '2px 6px', outline: 'none',
                          // Grow outwards by the border and padding, so neither the title nor the rows below move.
                          display: 'block', width: 'calc(100% + 14px)', margin: '-3px -7px',
                        }}
                      />
                      <SessionMeta session={session} />
                    </div>
                  ) : (
                    <>
                      <button
                        ref={(el) => {
                          if (el) openButtonRefs.current.set(session.id, el)
                          else openButtonRefs.current.delete(session.id)
                        }}
                        onClick={() => onSelect(session.id)}
                        aria-current={active ? 'true' : undefined}
                        className="nopy-focus flex-1 text-left cursor-pointer"
                        style={{ minWidth: 0, padding: '12px 4px 12px 24px', background: 'transparent', border: 'none', outlineOffset: -2 }}
                      >
                        <span className="flex items-center gap-1.5" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', fontWeight: 500, color: 'var(--ink)', marginBottom: 2 }}>
                          <span className="truncate" title={conversationTitle(session.title)}>{conversationTitle(session.title)}</span>
                          {generatingTitleId === session.id && (
                            <Loader2 size={12} color="var(--sage)" className="animate-spin" style={{ flexShrink: 0 }} />
                          )}
                        </span>
                        <SessionMeta session={session} />
                      </button>
                      {/* Quiet until the row is hovered or reached by keyboard. Touch has no hover, so always shown there. */}
                      <div
                        className="flex-shrink-0 flex items-center opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 pointer-coarse:opacity-100"
                        style={{ padding: '12px 18px 0 0', transition: 'opacity var(--transition-fast)' }}
                      >
                        <button
                          type="button"
                          aria-label={`Rename ${conversationTitle(session.title)}`}
                          title="Rename"
                          onClick={() => startRename(session)}
                          className="nopy-focus flex items-center justify-center cursor-pointer"
                          style={rowActionStyle}
                        >
                          <Pencil size={14} strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${conversationTitle(session.title)}`}
                          title="Delete"
                          onClick={() => setPendingDelete(session)}
                          className="nopy-focus flex items-center justify-center cursor-pointer"
                          style={rowActionStyle}
                        >
                          <Trash2 size={14} strokeWidth={1.8} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this conversation?"
        body={pendingDelete ? `“${conversationTitle(pendingDelete.title)}” will be removed permanently. This cannot be undone.` : ''}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

function SessionMeta({ session }: { session: ChatSessionMeta }) {
  return (
    <span className="block" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginTop: 2 }}>
      {formatDistanceToNow(new Date(session.updatedAt), { addSuffix: true })}
      {session.messageCount > 0 && ` · ${session.messageCount} ${session.messageCount === 1 ? 'message' : 'messages'}`}
    </span>
  )
}
