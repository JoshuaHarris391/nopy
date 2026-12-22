import { stringify as yamlStringify, parse as yamlParse } from 'yaml'
import { format, isValid } from 'date-fns'
import type { JournalEntry } from '../types/journal'
import type { PsychologicalProfile } from '../types/profile'
import { FrontmatterEntrySchema } from '../schemas/frontmatter'
import { EntryInsightSchema } from '../schemas/journal'

export function hasFileSystem(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function slugify(title: string, id: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug || id
}

export function entryToMarkdown(entry: JournalEntry): string {
  const frontmatter: Record<string, unknown> = {
    id: entry.id,
    title: entry.title,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    tags: entry.tags,
    indexed: entry.indexed,
    indexVersion: entry.indexVersion ?? (entry.indexed ? 1 : 0),
  }
  // An empty mood is written only when the writer cleared it, so that it is
  // still known to be their choice when the file is read back.
  if (entry.mood || entry.moodSource === 'writer') {
    frontmatter.mood = entry.mood
    if (entry.moodSource) frontmatter.moodSource = entry.moodSource
  }
  if (entry.summary) {
    frontmatter.summary = entry.summary
  }
  if (entry.indexModel) {
    frontmatter.indexModel = entry.indexModel
  }
  if (entry.indexedHash) {
    frontmatter.indexedHash = entry.indexedHash
  }
  if (entry.insight) {
    frontmatter.insight = entry.insight
  }

  const yaml = yamlStringify(frontmatter).trimEnd()
  return `---\n${yaml}\n---\n\n${entry.content}`
}

export function parseMarkdown(text: string): { frontmatter: Record<string, unknown>; content: string } {
  const match = text.match(/^---\n([\s\S]*?)\n---\n\n?([\s\S]*)$/)
  if (!match) {
    console.log('[fs] parseMarkdown: no frontmatter found')
    return { frontmatter: {}, content: text }
  }

  try {
    const frontmatter = (yamlParse(match[1]) ?? {}) as Record<string, unknown>
    console.log('[fs] parseMarkdown: frontmatter keys', Object.keys(frontmatter).length)
    return { frontmatter, content: match[2] }
  } catch (e) {
    console.warn('[fs] parseMarkdown: YAML parse failed, treating entry as plain markdown:', e)
    return { frontmatter: {}, content: text }
  }
}

/** File systems stop at 255 bytes; this leaves room for a number and ".md". */
const MAX_NAME_LENGTH = 200

/**
 * The name an entry's file should have, without ".md": its title, or its own
 * date when the title is empty or has nothing a file name can hold.
 */
function entryFileStem(entry: JournalEntry): string {
  const date = new Date(entry.createdAt)
  const fallback = isValid(date) ? format(date, 'yyyy-MM-dd') : entry.id
  return slugify(entry.title, fallback).slice(0, MAX_NAME_LENGTH).replace(/-$/, '')
}

/**
 * True when `filename` is already right for this entry: the stem itself, or
 * the stem with the number it was given because another entry had the name.
 * Case is ignored because macOS and Windows treat "Walk.md" and "walk.md" as
 * one file, so renaming between them would delete what was just written.
 */
function fitsStem(filename: string, stem: string, entry: JournalEntry): boolean {
  const name = filename.toLowerCase().replace(/\.md$/, '')
  if (name === stem) return true
  // Titles with no usable characters used to be filed under the entry's id.
  if (name === entry.id.toLowerCase() && !slugify(entry.title, '')) return true
  return name.startsWith(`${stem}-`) && /^([2-9]|[1-9]\d+)$/.test(name.slice(stem.length + 1))
}

/**
 * Write an entry to its markdown file and return the file's name.
 *
 * `currentFilename` is the file the entry already occupies, if any. It is kept
 * while it still fits the title; otherwise the entry moves to a new name. A
 * new name is never one that exists: a number is added until one is free, so
 * an entry can never overwrite another's file. Checking and then writing is
 * only safe one save at a time, which journalStore's queue ensures.
 */
export async function saveEntryToDisk(
  entry: JournalEntry,
  journalPath: string,
  currentFilename: string | undefined = entry.sourceFilename,
): Promise<string> {
  const stem = entryFileStem(entry)
  if (!hasFileSystem() || !journalPath) {
    console.log('[fs] saveEntryToDisk skipped:', { hasFs: hasFileSystem(), journalPath })
    return `${stem}.md`
  }

  const { mkdir, writeTextFile, exists, remove } = await import('@tauri-apps/plugin-fs')

  console.log('[fs] Saving entry to disk:', { id: entry.id, dir: journalPath })

  if (!(await exists(journalPath))) {
    console.log('[fs] Creating journal directory:', journalPath)
    await mkdir(journalPath, { recursive: true })
  }

  const markdown = entryToMarkdown(entry)

  if (currentFilename && fitsStem(currentFilename, stem, entry)) {
    await writeTextFile(`${journalPath}/${currentFilename}`, markdown)
    console.log('[fs] File written:', currentFilename)
    return currentFilename
  }

  let filename = `${stem}.md`
  for (let n = 2; await exists(`${journalPath}/${filename}`); n++) filename = `${stem}-${n}.md`

  // Write the new file before removing the old one, so the words are on disk
  // at every moment.
  const filePath = `${journalPath}/${filename}`
  await writeTextFile(filePath, markdown)
  console.log('[fs] File written:', filename)

  if (currentFilename) {
    const oldPath = `${journalPath}/${currentFilename}`
    try {
      if (await exists(oldPath)) await remove(oldPath)
    } catch (e) {
      // The old file cannot be removed, so the entry stays there: two files
      // must not hold one entry.
      console.warn('[fs] Could not rename, keeping', currentFilename, e)
      await writeTextFile(oldPath, markdown)
      await remove(filePath)
      return currentFilename
    }
  }
  return filename
}

/**
 * Show the entry's markdown file in the system file browser (Finder /
 * Explorer), selected inside its journal folder. No-op outside Tauri or
 * for an entry that has not been written to disk yet.
 */
export async function revealEntryOnDisk(entry: Pick<JournalEntry, 'sourceFilename'>, journalPath: string): Promise<void> {
  if (!hasFileSystem() || !journalPath || !entry.sourceFilename) return
  const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
  await revealItemInDir(`${journalPath}/${entry.sourceFilename}`)
}

export async function deleteEntryFromDisk(id: string, journalPath: string, sourceFilename?: string): Promise<void> {
  if (!hasFileSystem() || !journalPath) return

  const { remove, exists } = await import('@tauri-apps/plugin-fs')

  if (sourceFilename) {
    const filePath = `${journalPath}/${sourceFilename}`
    if (await exists(filePath)) {
      await remove(filePath)
      console.log('[fs] Deleted entry from disk:', sourceFilename)
      return
    }
  }

  // Fallback: scan directory for a file containing this ID in frontmatter
  const { readDir, readTextFile } = await import('@tauri-apps/plugin-fs')
  const files = await readDir(journalPath)
  for (const file of files) {
    if (!file.name?.endsWith('.md')) continue
    try {
      const text = await readTextFile(`${journalPath}/${file.name}`)
      if (text.includes(`id: ${id}`) || text.includes(`id: "${id}"`)) {
        await remove(`${journalPath}/${file.name}`)
        console.log('[fs] Deleted entry from disk (by ID scan):', file.name)
        return
      }
    } catch { /* skip unreadable */ }
  }
  console.warn('[fs] Could not find file to delete for entry:', id)
}

export async function saveProfileToDisk(profile: PsychologicalProfile, journalPath: string): Promise<void> {
  if (!hasFileSystem() || !journalPath) return

  const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs')
  const profilesDir = `${journalPath}/profiles`
  if (!(await exists(profilesDir))) {
    await mkdir(profilesDir, { recursive: true })
  }
  await writeTextFile(`${profilesDir}/profile.json`, JSON.stringify(profile, null, 2))
  console.log('[fs] Profile saved to disk')

  if (profile.fullProfile) {
    await writeTextFile(`${profilesDir}/psychological-profile.md`, profile.fullProfile)
    console.log('[fs] Full psychological profile saved to disk')
  }
}

const HISTORY_DIR = 'profiles/history'

/** Every generated profile is kept under profiles/history/<id>.json (+ .md for the full text). */
export async function saveProfileVersionToDisk(profile: PsychologicalProfile, journalPath: string): Promise<void> {
  if (!hasFileSystem() || !journalPath || !profile.id) return
  const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs')
  const dir = `${journalPath}/${HISTORY_DIR}`
  if (!(await exists(dir))) await mkdir(dir, { recursive: true })
  await writeTextFile(`${dir}/${profile.id}.json`, JSON.stringify(profile, null, 2))
  if (profile.fullProfile) await writeTextFile(`${dir}/${profile.id}.md`, profile.fullProfile)
  console.log('[fs] Profile version saved to disk:', profile.id)
}

/** All versions under profiles/history, newest first. Unparseable files are skipped with a warning. */
export async function loadProfileHistoryFromDisk(journalPath: string): Promise<PsychologicalProfile[]> {
  if (!hasFileSystem() || !journalPath) return []
  const { readDir, readTextFile, exists } = await import('@tauri-apps/plugin-fs')
  const dir = `${journalPath}/${HISTORY_DIR}`
  if (!(await exists(dir))) return []
  const { PsychologicalProfileSchema } = await import('../schemas/profile')
  const out: PsychologicalProfile[] = []
  for (const file of await readDir(dir)) {
    if (!file.name?.endsWith('.json')) continue
    try {
      const parsed = PsychologicalProfileSchema.safeParse(JSON.parse(await readTextFile(`${dir}/${file.name}`)))
      if (parsed.success && parsed.data.id) out.push(parsed.data)
      else console.warn('[fs] Skipping profile version that failed validation:', file.name)
    } catch (e) {
      console.warn('[fs] Skipping unreadable profile version:', file.name, e)
    }
  }
  return out.sort((a, b) => (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt))
}

export async function deleteProfileVersionFromDisk(id: string, journalPath: string): Promise<void> {
  if (!hasFileSystem() || !journalPath) return
  const { remove, exists } = await import('@tauri-apps/plugin-fs')
  for (const ext of ['json', 'md']) {
    const path = `${journalPath}/${HISTORY_DIR}/${id}.${ext}`
    if (await exists(path)) await remove(path)
  }
  console.log('[fs] Profile version removed from disk:', id)
}

export function extractDateFromFilename(filename: string): string | null {
  const match = filename.match(/(\d{4}-\d{2}-\d{2})/)
  if (!match) return null
  try {
    // Use the date from filename + midday UTC to avoid timezone-shift issues
    const [year, month, day] = match[1].split('-').map(Number)
    const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
    if (isNaN(date.getTime())) return null
    return date.toISOString()
  } catch {
    return null
  }
}

export async function loadEntriesFromDisk(journalPath: string): Promise<JournalEntry[]> {
  if (!hasFileSystem() || !journalPath) return []

  const { readDir, readTextFile, exists } = await import('@tauri-apps/plugin-fs')

  if (!(await exists(journalPath))) return []

  const entries: JournalEntry[] = []
  const dirEntries = await readDir(journalPath)

  for (const file of dirEntries) {
    if (!file.name?.endsWith('.md')) continue
    try {
      const text = await readTextFile(`${journalPath}/${file.name}`)
      const { frontmatter, content } = parseMarkdown(text)
      const rawHasFrontmatter = Object.keys(frontmatter).length > 0

      // Validate frontmatter through schema — discard bad metadata but preserve content
      const frontmatterResult = FrontmatterEntrySchema.safeParse(frontmatter)
      if (!frontmatterResult.success) {
        console.warn('[fs] Invalid frontmatter in', file.name, frontmatterResult.error.issues)
      }
      const fm = frontmatterResult.success ? frontmatterResult.data : null
      const hasFrontmatter = rawHasFrontmatter && fm !== null
      // The insight record is validated with a catch(null): a record that no
      // longer matches the schema is dropped rather than making the entry
      // unloadable. Say so, and why, or the entry silently reads as "needs
      // re-indexing" with no trace of the cause.
      if (frontmatter.insight != null && fm && fm.insight == null) {
        const check = EntryInsightSchema.safeParse(frontmatter.insight)
        console.warn('[fs] Dropped unreadable index record in', file.name, check.success ? '' : check.error.issues)
      }

      const filenameDate = extractDateFromFilename(file.name)
      const nameWithoutExt = file.name.replace('.md', '')
      const titleAfterDate = nameWithoutExt
        .replace(/^\d{4}-\d{2}-\d{2}[-_]?/, '')
        .replace(/[-_]/g, ' ')
        .trim()
      const titleFromFilename = titleAfterDate || nameWithoutExt

      console.log('[fs] loadEntriesFromDisk: file', file.name, '| type', hasFrontmatter ? 'nopy' : 'plain import', '| frontmatter valid', frontmatterResult.success)
      entries.push({
        id: fm?.id || crypto.randomUUID(),
        title: hasFrontmatter
          // An empty title is the writer's choice; only a missing one is filled in.
          ? fm?.title ?? file.name.replace('.md', '')
          : titleFromFilename || file.name.replace('.md', ''),
        content: hasFrontmatter ? content : text,
        createdAt: fm?.createdAt || filenameDate || new Date().toISOString(),
        updatedAt: fm?.updatedAt || filenameDate || new Date().toISOString(),
        mood: fm?.mood ?? null,
        moodSource: fm?.moodSource ?? null,
        tags: fm?.tags ?? [],
        summary: fm?.summary ?? null,
        indexed: hasFrontmatter ? (fm?.indexed ?? false) : false,
        insight: hasFrontmatter ? (fm?.insight ?? null) : null,
        // Entries written before versioning carry only `indexed`; treat an
        // indexed one as the legacy summary-only shape (v1).
        indexVersion: hasFrontmatter ? (fm?.indexVersion ?? (fm?.indexed ? 1 : 0)) : 0,
        indexModel: hasFrontmatter ? (fm?.indexModel ?? null) : null,
        indexedHash: hasFrontmatter ? (fm?.indexedHash ?? null) : null,
        sourceFilename: file.name,
      })
    } catch (e) {
      console.error('[fs] Error reading entry file:', file.name, e)
    }
  }

  console.log(`[fs] Loaded ${entries.length} entries from disk`)
  return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export async function grantFsScope(path: string): Promise<void> {
  if (!hasFileSystem() || !path) return
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('grant_fs_scope', { path })
    console.log('[fs] Granted scope for:', path)
  } catch (e) {
    console.error('[fs] Failed to grant scope:', e)
  }
}

/**
 * Whether a path exists on disk. Returns false on the web build (no fs) or for
 * an empty path. The journal launcher uses this to flag recents whose folder
 * has been moved/deleted and to guard against creating over an existing folder.
 */
export async function journalPathExists(path: string): Promise<boolean> {
  if (!hasFileSystem() || !path) return false
  const { exists } = await import('@tauri-apps/plugin-fs')
  return exists(path)
}

/**
 * Create a journal folder (and any missing parent directories). No-op on the
 * web build or for an empty path.
 */
export async function createJournalFolder(path: string): Promise<void> {
  if (!hasFileSystem() || !path) return
  const { mkdir } = await import('@tauri-apps/plugin-fs')
  await mkdir(path, { recursive: true })
}

export async function pickJournalDirectory(): Promise<string | null> {
  if (!hasFileSystem()) return null
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({ directory: true, title: 'Choose journal location' })
  if (selected) {
    // Grant fs scope for the selected directory
    await grantFsScope(selected as string)
  }
  return selected as string | null
}
