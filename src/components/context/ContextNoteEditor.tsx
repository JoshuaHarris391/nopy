import { useState, useEffect, useRef } from 'react'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { keepTabInside } from '../../utils/keepTabInside'
import type { ContextNote } from '../../types/context'

interface ContextNoteEditorProps {
  /** Existing note to edit, or null to create a new one. */
  note: ContextNote | null
  onSave: (data: { title: string; content: string; tags: string[] }) => void
  onClose: () => void
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--stone)',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--warm-cream)',
  color: 'var(--ink)',
  outline: 'none',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-ui)',
  padding: '9px 13px',
}

/**
 * Modal markdown editor for a context note (title + body + tags). The caller
 * mounts this only when open, with a `key` per note id, so initial state comes
 * straight from props — no syncing effect needed.
 *
 * Nothing is stored until Save, so every way out asks first once something has
 * been typed.
 */
export function ContextNoteEditor({ note, onSave, onClose }: ContextNoteEditorProps) {
  const initial = {
    title: note?.title ?? '',
    content: note?.content ?? '',
    tags: note?.tags.join(', ') ?? '',
  }
  const [title, setTitle] = useState(initial.title)
  const [content, setContent] = useState(initial.content)
  const [tagsInput, setTagsInput] = useState(initial.tags)
  const [askingToDiscard, setAskingToDiscard] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  /** The field being written in, so "Keep writing" puts the cursor back there. */
  const lastFieldRef = useRef<HTMLElement | null>(null)

  // Focus the title on open, and hand focus back on close. No setState here,
  // so this is a side-effect-only effect.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    titleRef.current?.focus()
    return () => { opener?.focus() }
  }, [])

  const changed = title !== initial.title || content !== initial.content || tagsInput !== initial.tags

  const requestClose = () => {
    if (changed) setAskingToDiscard(true)
    else onClose()
  }

  useKeyboardShortcut('escape', requestClose)

  // Runs after the question has handed focus back to whatever was clicked,
  // which may be Cancel or nothing at all.
  useEffect(() => {
    if (askingToDiscard) return () => { lastFieldRef.current?.focus() }
  }, [askingToDiscard])

  const save = () => {
    const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean)
    onSave({ title: title.trim() || 'Untitled', content, tags })
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={note ? 'Edit note' : 'New note'}
        tabIndex={-1}
        className="fixed inset-0 flex items-center justify-center z-50"
        style={{ background: 'rgba(44, 62, 44, 0.3)', padding: 24, outline: 'none' }}
        onClick={requestClose}
        onKeyDown={keepTabInside}
        onFocus={(e) => { if (e.target.matches('input, textarea')) lastFieldRef.current = e.target }}
      >
        <div
          className="flex flex-col w-full"
          style={{
            gap: 14, maxWidth: 640, maxHeight: '85vh',
            background: 'var(--parchment)', border: '1px solid var(--stone)',
            borderRadius: 'var(--radius-surface)', padding: '24px 28px',
            boxShadow: '0 12px 40px var(--shadow-warm-deep)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-body)', fontWeight: 600, color: 'var(--ink)' }}>
            {note ? 'Edit note' : 'New note'}
          </h3>

          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Title"
            placeholder="Title (e.g. My relationship with Dad)"
            style={fieldStyle}
          />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            aria-label="Note"
            placeholder="Write anything you want your companion to know — past relationships, childhood, breakthroughs, values…"
            style={{ ...fieldStyle, minHeight: 220, resize: 'vertical', fontFamily: 'var(--font-body)', lineHeight: 1.6 }}
          />

          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            aria-label="Tags"
            placeholder="Tags, comma-separated (optional) — childhood, relationships"
            style={fieldStyle}
          />
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', margin: 0 }}>
            Tags help you organise — they are never sent to the model.
          </p>

          <div className="flex gap-2 justify-end" style={{ marginTop: 4 }}>
            <Button variant="secondary" onClick={requestClose}>Cancel</Button>
            <Button variant="primary" onClick={save}>Save</Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={askingToDiscard}
        title="Discard your changes?"
        body="What you wrote here hasn’t been saved."
        confirmLabel="Discard"
        cancelLabel="Keep writing"
        onConfirm={onClose}
        onCancel={() => setAskingToDiscard(false)}
      />
    </>
  )
}
