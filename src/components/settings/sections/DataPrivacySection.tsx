import { useState, useCallback } from 'react'
import { FolderOpen, BookOpen } from 'lucide-react'
import { SettingsSection } from '../../ui/SettingsSection'
import { SettingsRow } from '../../ui/SettingsRow'
import { NewJournalDialog } from '../../ui/NewJournalDialog'
import { useSettingsStore } from '../../../stores/settingsStore'
import { hasFileSystem, pickJournalDirectory, grantFsScope, slugify } from '../../../services/fs'
import { switchJournal as runJournalSwitch } from '../../../services/journalSwitch'

const buttonStyle: React.CSSProperties = {
  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', padding: '6px 12px',
  border: '1px solid var(--stone)', borderRadius: 'var(--radius-sm)',
  background: 'transparent', color: 'var(--ink)',
  transition: 'all var(--transition-gentle)',
}

export function DataPrivacySection() {
  const journalPath = useSettingsStore((s) => s.journalPath)
  const canPickDirectory = hasFileSystem()
  const [status, setStatus] = useState<{ text: string; failed: boolean } | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const flashStatus = useCallback((text: string, failed = false) => {
    setStatus({ text, failed })
    if (!failed) setTimeout(() => setStatus(null), 4000)
  }, [])

  const switchJournal = useCallback(async (path: string, label = 'Journal switched') => {
    let result
    try {
      result = await runJournalSwitch(path)
    } catch (e) {
      flashStatus(e instanceof Error ? e.message : 'Could not open the journal.', true)
      return
    }
    const { added, profileLoaded, contextNotes } = result

    const bits = [`${added} entries`]
    if (contextNotes > 0) bits.push(`${contextNotes} notes for the companion`)
    if (profileLoaded) bits.push('existing profile restored')
    flashStatus(`${label} — ${bits.join(', ')}`)
  }, [flashStatus])

  const handleSelectJournal = useCallback(async () => {
    const path = await pickJournalDirectory()
    if (!path) return
    await switchJournal(path)
  }, [switchJournal])

  const handleCreateJournal = useCallback(async (name: string) => {
    const slug = slugify(name, name)
    if (!slug) {
      flashStatus('Invalid journal name')
      return
    }
    const parent = await pickJournalDirectory()
    if (!parent) return
    const newPath = `${parent}/${slug}`
    const { mkdir, exists } = await import('@tauri-apps/plugin-fs')
    if (await exists(newPath)) {
      flashStatus(`Folder already exists at ${newPath}`)
      return
    }
    await mkdir(newPath, { recursive: true })
    await grantFsScope(newPath)
    setShowCreate(false)
    await switchJournal(newPath, 'New journal created')
  }, [switchJournal, flashStatus])

  return (
    <SettingsSection id="journal" title="Journal">
      <SettingsRow
        label="Folder"
        description={journalPath || (canPickDirectory ? 'Not set — entries stored in browser only' : 'Run the desktop app to save entries as local files')}
        descriptionFont="mono"
      >
        {canPickDirectory && (
          <button onClick={handleSelectJournal} className="flex items-center gap-1.5 cursor-pointer" style={buttonStyle}>
            <FolderOpen size={13} strokeWidth={1.8} />
            Change folder…
          </button>
        )}
      </SettingsRow>

      {canPickDirectory && (
        <SettingsRow label="New journal" description="Create an empty journal folder and switch to it">
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 cursor-pointer"
            style={buttonStyle}
          >
            <BookOpen size={13} strokeWidth={1.8} />
            Create…
          </button>
        </SettingsRow>
      )}

      {status && (
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: status.failed ? 'var(--coral-text)' : 'var(--green-text)', padding: '8px 0', overflowWrap: 'break-word' }}>
          {status.text}
        </div>
      )}

      {showCreate && (
        <NewJournalDialog
          onCreate={handleCreateJournal}
          onCancel={() => setShowCreate(false)}
        />
      )}
    </SettingsSection>
  )
}
