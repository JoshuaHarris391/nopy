import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from '../components/sidebar/Sidebar'
import { BottomNav } from '../components/sidebar/BottomNav'
import { Launch } from '../components/launcher/Launch'
import { HistoryMirror } from './HistoryMirror'
import { hasFileSystem } from '../services/fs'

export function AppShell() {
  // Non-persisted, so every app start (fresh JS heap) goes through Launch.
  // Desktop-only — the web build has no native folders to open.
  const [journalOpen, setJournalOpen] = useState(() => !hasFileSystem())

  return (
    <div className="flex h-screen" style={{ animation: 'appIn 700ms ease-out 150ms forwards', opacity: 0 }}>
      <HistoryMirror />
      {journalOpen ? (
        <>
          <Sidebar />
          <main className="app-main flex-1 flex flex-col overflow-hidden">
            <Outlet />
          </main>
          <BottomNav />
        </>
      ) : (
        <Launch onOpen={() => setJournalOpen(true)} />
      )}
    </div>
  )
}
