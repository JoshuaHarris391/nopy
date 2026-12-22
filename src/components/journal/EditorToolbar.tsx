import { Minus, Plus, MessageCircle, RefreshCw, Loader2 } from 'lucide-react'
import { Button } from '../ui/Button'
import type { TaskState } from '../../hooks/useCancellableTask'

const TEXT_SIZES = [14, 16, 18, 20, 22]

interface EditorToolbarProps {
  wordCount: number
  readTime: number
  textSizeIndex: number
  onTextSizeChange: (index: number) => void
  onTalk: () => void
  /** False while nothing is written, so there is nothing to talk about. */
  canTalk: boolean
  /** The entry already has a conversation, which the button goes back to. */
  hasConversation: boolean
  indexed: boolean
  reindexState: TaskState
  canReindex: boolean
  reindexReady: boolean
  onReindex: () => void
  /** Fade in on mount, e.g. after a page turn reveals the live editor under its preview. */
  fadeIn?: boolean
  /** Journal-only mode: drop the index status, Index button and companion button. */
  privateMode?: boolean
}

export function EditorToolbar({
  wordCount,
  readTime,
  textSizeIndex,
  onTextSizeChange,
  onTalk,
  canTalk,
  hasConversation,
  indexed,
  reindexState,
  canReindex,
  reindexReady,
  onReindex,
  fadeIn = false,
  privateMode = false,
}: EditorToolbarProps) {
  const reindexing = reindexState === 'running'
  const reindexDisabled = !canReindex || !reindexReady
  const reindexTitle = !reindexReady
    ? 'Configure an AI provider in Settings to index entries'
    : !canReindex
      ? 'Save the entry with some content before indexing'
      : reindexing
        ? 'Stop indexing'
        : indexed
          ? 'Re-index this entry'
          : 'Index this entry'

  return (
    <div
      className="h-full flex justify-between items-center"
      style={{ animation: fadeIn ? 'appIn 700ms ease-out 120ms both' : undefined }}
    >
      <div className="flex items-center gap-4" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
        <span>{wordCount} words</span>
        <span>·</span>
        <span>~{readTime} min read</span>
        <span>·</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onTextSizeChange(Math.max(0, textSizeIndex - 1))}
            disabled={textSizeIndex === 0}
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 22,
              height: 22,
              borderRadius: 'var(--radius-sm)',
              background: 'transparent',
              border: '1px solid var(--stone)',
              color: textSizeIndex === 0 ? 'var(--stone)' : 'var(--sage)',
              transition: 'all var(--transition-gentle)',
              cursor: textSizeIndex === 0 ? 'default' : 'pointer',
              padding: 0,
            }}
            title="Decrease text size"
            aria-label="Decrease text size"
          >
            <Minus size={11} strokeWidth={2} />
          </button>
          <span style={{ minWidth: 18, textAlign: 'center', fontSize: 'var(--text-meta)' }}>
            {TEXT_SIZES[textSizeIndex]}
          </span>
          <button
            onClick={() => onTextSizeChange(Math.min(TEXT_SIZES.length - 1, textSizeIndex + 1))}
            disabled={textSizeIndex === TEXT_SIZES.length - 1}
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 22,
              height: 22,
              borderRadius: 'var(--radius-sm)',
              background: 'transparent',
              border: '1px solid var(--stone)',
              color: textSizeIndex === TEXT_SIZES.length - 1 ? 'var(--stone)' : 'var(--sage)',
              transition: 'all var(--transition-gentle)',
              cursor: textSizeIndex === TEXT_SIZES.length - 1 ? 'default' : 'pointer',
              padding: 0,
            }}
            title="Increase text size"
            aria-label="Increase text size"
          >
            <Plus size={11} strokeWidth={2} />
          </button>
        </div>
        {!privateMode && (
          <>
        <span>·</span>
        <div
          className="flex items-center gap-1.5"
          title={indexed ? 'This entry has been indexed' : 'This entry has not been indexed yet'}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: indexed ? 'var(--gentle-green)' : 'var(--stone)',
              flexShrink: 0,
            }}
          />
          <span>{indexed ? 'Indexed' : 'Not indexed'}</span>
        </div>
        <button
          onClick={onReindex}
          disabled={reindexDisabled}
          className="flex items-center justify-center"
          style={{
            height: 22,
            padding: '0 8px',
            gap: 4,
            borderRadius: 'var(--radius-sm)',
            background: 'transparent',
            border: '1px solid var(--stone)',
            color: 'var(--sage-text)',
            opacity: reindexDisabled ? 0.5 : 1,
            fontFamily: 'var(--font-ui)',
            fontSize: 'var(--text-meta)',
            transition: 'all var(--transition-gentle)',
            cursor: reindexDisabled ? 'default' : 'pointer',
          }}
          title={reindexTitle}
          aria-label={reindexTitle}
        >
          {reindexing
            ? <Loader2 size={11} strokeWidth={2} className="animate-spin" />
            : <RefreshCw size={11} strokeWidth={2} />}
          {reindexing ? 'Indexing' : indexed ? 'Re-index' : 'Index'}
        </button>
        {reindexState === 'error' && (
          <span style={{ color: 'var(--coral-text)', fontWeight: 500 }}>Failed</span>
        )}
        {reindexState === 'done' && (
          <span style={{ color: 'var(--green-text)', fontWeight: 500 }}>Indexed</span>
        )}
          </>
        )}
      </div>
      {!privateMode && (
        <Button
          variant="secondary"
          onClick={onTalk}
          disabled={!canTalk}
          title={canTalk ? undefined : 'Write something first'}
          className="nopy-focus"
          style={canTalk ? undefined : { opacity: 0.5, cursor: 'default' }}
        >
          <MessageCircle size={13} strokeWidth={1.8} />
          {hasConversation ? 'Continue the conversation' : 'Talk it through'}
        </Button>
      )}
    </div>
  )
}

export { TEXT_SIZES }
