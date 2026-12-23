import { plainText } from '../../utils/plainText'
import type { JournalEntry } from '../../types/journal'

/** More than two lines of the title column at its widest. */
const OPENING_LENGTH = 240

/** What a row calls its entry: the title, or the start of the text, as the date is already in the row. */
export function rowTitle(entry: JournalEntry): string {
  return entry.title.trim() || plainText(entry.content, OPENING_LENGTH).replaceAll('\n', ' ') || 'Empty entry'
}
