import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { keepTabInside } from '../../utils/keepTabInside'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  body: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * A question over the page, with the safe answer focused. Rendered at
 * document.body so it covers everything, whichever panel asked it.
 */
export function ConfirmDialog({
  open, title, body, confirmLabel = 'Delete', cancelLabel = 'Cancel', danger = true, onConfirm, onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    prevFocusRef.current = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    return () => { prevFocusRef.current?.focus() }
  }, [open])

  useKeyboardShortcut('escape', onCancel, open)

  if (!open) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ background: 'rgba(44, 62, 44, 0.3)', outline: 'none' }}
      onClick={onCancel}
      onKeyDown={keepTabInside}
    >
      <div
        className="flex flex-col gap-4"
        style={{
          background: 'var(--parchment)', border: '1px solid var(--stone)',
          borderRadius: 'var(--radius-surface)', padding: '28px 32px',
          maxWidth: 420, boxShadow: '0 12px 40px var(--shadow-warm-deep)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-body)', fontWeight: 600, color: 'var(--ink)' }}>
          {title}
        </h3>
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--manuscript)', lineHeight: 1.6 }}>
          {body}
        </p>
        <div className="flex gap-2 justify-end">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
