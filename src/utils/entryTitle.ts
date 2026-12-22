import { format, isValid } from 'date-fns'
import type { JournalEntry } from '../types/journal'

/** What to call an entry: its title, or its own date when the writer gave it none. */
export function entryTitle(entry: Pick<JournalEntry, 'title' | 'createdAt'>): string {
  const title = entry.title.trim()
  if (title) return title
  const date = new Date(entry.createdAt)
  return isValid(date) ? format(date, 'EEEE d MMMM yyyy') : 'Undated entry'
}
