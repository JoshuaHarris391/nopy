import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { Button } from '../../ui/Button'
import { useJournalStore } from '../../../stores/journalStore'
import { useSettingsStore } from '../../../stores/settingsStore'
import { hasFileSystem } from '../../../services/fs'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { SEARCH_STATE } from '../../index/searchState'

const iconOnly: React.CSSProperties = { width: 34, height: 34, padding: 0, justifyContent: 'center' }

/** Sync, Search and New Entry, shared by the shelf and the open book. */
export function JournalHeaderActions() {
  const navigate = useNavigate()
  const syncFromDisk = useJournalStore((s) => s.syncFromDisk)
  const syncing = useJournalStore((s) => s.syncing)
  const journalPath = useSettingsStore((s) => s.journalPath)
  const [syncResult, setSyncResult] = useState<string | null>(null)
  const canSync = hasFileSystem() && !!journalPath
  // Beside an open sidebar in a small window, the word would cost the trail its first step.
  const wide = useMediaQuery('(min-width: 1024px)')

  const handleSync = async () => {
    if (syncing) return
    setSyncResult(null)
    const { added, updated, removed } = await syncFromDisk()
    if (added === 0 && updated === 0 && removed === 0) {
      setSyncResult('Already up to date')
    } else {
      const parts = []
      if (added > 0) parts.push(`${added} new`)
      if (updated > 0) parts.push(`${updated} updated`)
      if (removed > 0) parts.push(`${removed} removed`)
      setSyncResult(parts.join(', '))
    }
    setTimeout(() => setSyncResult(null), 3000)
  }

  return (
    <>
      {canSync && (
        <>
          {/* Always on the page: a screen reader only speaks changes to a region it already knows. */}
          <span role="status" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--green-text)' }}>
            {syncResult}
          </span>
          {/* Not `disabled` while it works: that would take the focus off it. */}
          <Button
            variant="secondary"
            className="nopy-focus"
            onClick={handleSync}
            aria-disabled={syncing}
            aria-label={syncing ? 'Syncing' : 'Sync'}
            title={syncing ? 'Syncing...' : 'Sync with your journal folder'}
            style={iconOnly}
          >
            <RefreshCw size={14} strokeWidth={2} className={syncing ? 'animate-spin' : ''} />
          </Button>
        </>
      )}
      <Button
        variant="secondary"
        onClick={() => navigate('/journal/list', { state: SEARCH_STATE })}
        {...(!wide && { 'aria-label': 'Search', title: 'Search', style: iconOnly })}
      >
        <Search size={14} strokeWidth={2} />
        {wide && 'Search'}
      </Button>
      <Button variant="primary" onClick={() => navigate('/journal/new')}>
        <Plus size={14} strokeWidth={2} />
        New Entry
      </Button>
    </>
  )
}
