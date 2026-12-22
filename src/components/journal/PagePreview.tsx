import { useRef } from 'react'
import { MoodBar } from '../ui/MoodBar'
import { DateTimePicker } from '../ui/DateTimePicker'
import { TEXT_SIZES } from './EditorToolbar'
import { EntryPage } from './EntryPage'
import { TITLE_STYLE, bodyStyle } from './entryPageStyles'
import { useAutoResizeTextarea } from '../../hooks/useAutoResizeTextarea'
import type { JournalEntry } from '../../types/journal'

interface PagePreviewProps {
  entry: JournalEntry
  textSizeIndex: number
}

/**
 * A neighbouring diary page as it will look once turned to. Built from the
 * same page and elements as the editor (a read-only input and textarea with the
 * editor's styles and the same auto-resize), so every measurement matches and
 * the swap from preview to live editor after a turn is invisible.
 * The carousel marks the slot inert, so nothing here can take focus.
 */
export function PagePreview({ entry, textSizeIndex }: PagePreviewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  useAutoResizeTextarea(textareaRef, entry.content, [textSizeIndex])

  return (
    <div className="h-full" style={{ pointerEvents: 'none' }}>
      <EntryPage>
        <input
          type="text"
          readOnly
          tabIndex={-1}
          value={entry.title}
          placeholder="What's on your mind today?"
          style={TITLE_STYLE}
        />

        <MoodBar value={entry.mood?.value ?? null} onChange={() => {}} />

        <div style={{ margin: '8px 0 28px' }}>
          <DateTimePicker value={entry.createdAt} onChange={() => {}} />
        </div>

        <textarea
          ref={textareaRef}
          readOnly
          tabIndex={-1}
          value={entry.content}
          placeholder="Begin writing..."
          style={bodyStyle(TEXT_SIZES[textSizeIndex])}
        />
      </EntryPage>
    </div>
  )
}
