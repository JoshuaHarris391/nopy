import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from '../components/sidebar/Sidebar'
import { BottomNav } from '../components/sidebar/BottomNav'
import { JournalLauncher } from '../components/launcher/JournalLauncher'
import { HistoryMirror } from './HistoryMirror'
import { hasFileSystem } from '../services/fs'

export function AppShell() {
  // Non-persisted, so it resets on every app start (fresh JS heap): the journal
  // launcher shows each launch until the user opens or creates a journal.
  // Desktop-only — the web build has no native folders to choose.
  const [journalOpen, setJournalOpen] = useState(() => !hasFileSystem())

  return (
    <div className="flex h-screen" style={{ animation: 'appIn 700ms ease-out 150ms forwards', opacity: 0 }}>
      <HistoryMirror />
      <Sidebar />
      <main className="app-main flex-1 flex flex-col overflow-hidden">
        <Outlet />
      </main>
      <BottomNav />
      {!journalOpen && <JournalLauncher onChosen={() => setJournalOpen(true)} />}
    </div>
  )
}
