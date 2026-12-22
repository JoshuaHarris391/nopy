import { monthOf } from '../../services/journalBooks'
import { entryTitle } from '../../utils/entryTitle'
import { rowTitle } from './rowTitle'
import type { JournalEntry } from '../../types/journal'

/**
 * Whether the search box finds this entry: by its title, by what this list or
 * any other page calls it when it has none, or by its text. Tags and summary
 * count too, except in private mode, where they are not on show and a match
 * could not be explained.
 */
export function matchesSearch(entry: JournalEntry, search: string, privateMode: boolean): boolean {
  const q = search.trim().toLowerCase()
  if (!q) return true
  const has = (text: string) => text.toLowerCase().includes(q)
  return (
    has(entryTitle(entry)) ||
    has(rowTitle(entry)) ||
    has(entry.content) ||
    (!privateMode && (entry.tags.some(has) || has(entry.summary ?? '')))
  )
}

/** Splits a list that is in date order into its years, keeping the order. */
export function groupByYear(entries: JournalEntry[]): { year: number; entries: JournalEntry[] }[] {
  const groups: { year: number; entries: JournalEntry[] }[] = []
  for (const entry of entries) {
    const { year } = monthOf(entry.createdAt)
    const last = groups[groups.length - 1]
    if (last?.year === year) last.entries.push(entry)
    else groups.push({ year, entries: [entry] })
  }
  return groups
}
