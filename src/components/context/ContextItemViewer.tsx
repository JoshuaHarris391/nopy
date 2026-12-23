import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Button } from '../ui/Button'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { keepTabInside } from '../../utils/keepTabInside'
import { renderMarkdown } from '../../utils/renderMarkdown'

interface ContextItemViewerProps {
  /** Card title, shown as the modal heading. */
  title: string
  /** The text this card adds to the prompt, exactly as it is sent. */
  markdown: string
  /** Label for the button that opens the card's full page (e.g. "All entries"). */
  fullPageLabel: string
  /** Optional control rendered in the header beside the title (e.g. how many entries to read). */
  control?: React.ReactNode
  onOpenFull: () => void
  onClose: () => void
}

/** How far each key moves the text, as a share of its height. */
const SCROLL_KEYS: Record<string, number> = { ArrowDown: 0.15, ArrowUp: -0.15, PageDown: 0.9, PageUp: -0.9 }

/**
 * Shows the exact text that the profile or the recent entries add to the
 * companion's prompt. It cannot be edited here, so a button leads to the page
 * where it comes from.
 */
export function ContextItemViewer({ title, markdown, fullPageLabel, control, onOpenFull, onClose }: ContextItemViewerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const textRef = useRef<HTMLDivElement>(null)

  // Focus the close button on open, and hand focus back to the card on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => { opener?.focus() }
  }, [])

  useKeyboardShortcut('escape', onClose)

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    keepTabInside(e)
    // Tab goes from control to control, so the text itself never has focus to scroll with.
    const share = SCROLL_KEYS[e.key]
    if (!share || !textRef.current || (e.target as HTMLElement).matches('input')) return
    e.preventDefault()
    textRef.current.scrollTop += share * textRef.current.clientHeight
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ background: 'rgba(44, 62, 44, 0.3)', padding: 24, outline: 'none' }}
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <style>{`
        .context-markdown h1 { font-family: var(--font-display); font-size: var(--text-h2); font-weight: 600; color: var(--ink); margin: 24px 0 14px; line-height: 1.3; }
        .context-markdown h2 { font-family: var(--font-heading); font-size: var(--text-title); font-weight: 500; color: var(--ink); margin: 22px 0 10px; line-height: 1.4; }
        .context-markdown h2:first-child { margin-top: 0; }
        .context-markdown h3 { font-family: var(--font-heading); font-size: var(--text-ui); font-weight: 500; color: var(--bark-text); margin: 18px 0 8px; line-height: 1.4; }
        .context-markdown p { margin: 0 0 12px; }
        .context-markdown ul, .context-markdown ol { margin: 0 0 12px; padding-left: 22px; }
        .context-markdown li { margin-bottom: 4px; }
        .context-markdown blockquote { border-left: 3px solid var(--amber); padding: 8px 16px; margin: 14px 0; color: var(--bark-text); font-style: italic; background: var(--warm-cream); border-radius: 0 var(--radius-surface) var(--radius-surface) 0; }
        .context-markdown strong { font-weight: 600; color: var(--ink); }
        .context-markdown hr { border: none; border-top: 1px solid var(--stone); margin: 20px 0; }
        .context-markdown table { border-collapse: collapse; width: 100%; margin: 0 0 12px; font-size: var(--text-label); }
        .context-markdown th, .context-markdown td { border: 1px solid var(--stone); padding: 6px 10px; text-align: left; vertical-align: top; }
        .context-markdown th { background: var(--warm-cream); font-weight: 600; color: var(--ink); }
      `}</style>
      <div
        className="flex flex-col w-full"
        style={{
          gap: 14, maxWidth: 680, maxHeight: '85vh',
          background: 'var(--parchment)', border: '1px solid var(--stone)',
          borderRadius: 'var(--radius-surface)', padding: '24px 28px',
          boxShadow: '0 12px 40px var(--shadow-warm-deep)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between" style={{ gap: 16 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-body)', fontWeight: 600, color: 'var(--ink)' }}>
            {title}
          </h3>
          {control}
        </div>

        <div
          ref={textRef}
          className="context-markdown flex-1 overflow-y-auto"
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--text-ui)',
            lineHeight: 1.7,
            color: 'var(--manuscript)',
          }}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(markdown.trimStart()) }}
        />

        <div className="flex gap-2 justify-end" style={{ marginTop: 4 }}>
          <Button variant="secondary" onClick={onOpenFull}>{fullPageLabel}</Button>
          <Button ref={closeRef} variant="primary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}
