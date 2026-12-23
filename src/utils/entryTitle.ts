import { differenceInCalendarDays, format, isSameYear, isValid } from 'date-fns'
import type { JournalEntry } from '../types/journal'

/**
 * A date, with or without a time or a number after it: what a file name such as
 * "2026-12-23.md", "2026-12-23-2.md" or "2026-12-23 09.30.md" gives as a title.
 */
const ONLY_A_DATE = /^\d{4}-\d{2}-\d{2}(?:[T\s_-][\d:.\s_-]*)?$/

/** False when the title is empty, or only a date that came from the entry's file name. */
export function hasOwnTitle(title: string): boolean {
  return title.trim() !== '' && !ONLY_A_DATE.test(title.trim())
}

/** What to call an entry: its title, or its own date when the writer gave it none. */
export function entryTitle(entry: Pick<JournalEntry, 'title' | 'createdAt'>): string {
  const title = entry.title.trim()
  if (title) return title
  const date = new Date(entry.createdAt)
  return isValid(date) ? format(date, 'EEEE d MMMM yyyy') : 'Undated entry'
}

/**
 * How a sentence speaks of an entry: “The long way home”, or "today’s entry"
 * when it has no title of its own. The day is the entry's own date, which the
 * writer can change, not the one in a file's name.
 */
export function entryInWords(entry: Pick<JournalEntry, 'title' | 'createdAt'>, now: Date): string {
  // A conversation's copy of an untitled entry has its date as the title.
  if (hasOwnTitle(entry.title) && entry.title !== entryTitle({ ...entry, title: '' })) return `“${entry.title.trim()}”`
  const date = new Date(entry.createdAt)
  if (!isValid(date)) return 'an undated entry'
  const daysAgo = differenceInCalendarDays(now, date)
  if (daysAgo === 0) return 'today’s entry'
  if (daysAgo === 1) return 'yesterday’s entry'
  if (daysAgo > 1 && daysAgo < 7) return `${format(date, 'EEEE')}’s entry`
  return `the entry of ${format(date, isSameYear(date, now) ? 'd MMMM' : 'd MMMM yyyy')}`
}
