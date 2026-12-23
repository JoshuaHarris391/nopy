import { useEffect, useRef, useState } from 'react'
import { Outlet, useMatch } from 'react-router-dom'
import { Sidebar } from '../components/sidebar/Sidebar'
import { BottomNav } from '../components/sidebar/BottomNav'
import { Launch } from '../components/launcher/Launch'
import { HistoryMirror } from './HistoryMirror'
import { hasFileSystem } from '../services/fs'

export function AppShell() {
  // Non-persisted, so every app start (fresh JS heap) goes through Launch.
  // Desktop-only — the web build has no native folders to open.
  const [journalOpen, setJournalOpen] = useState(() => !hasFileSystem())

  // A conversation has the window to itself.
  const inConversation = useMatch('/chat/:conversationId') !== null
  const onCompanionPage = useMatch('/chat') !== null

  // Leaving one takes the button that was pressed off the page. The companion's
  // page finds focus a place of its own.
  const mainRef = useRef<HTMLElement>(null)
  const wasInConversation = useRef(inConversation)
  useEffect(() => {
    const left = wasInConversation.current && !inConversation
    wasInConversation.current = inConversation
    if (left && !onCompanionPage && document.activeElement === document.body) mainRef.current?.focus({ preventScroll: true })
  }, [inConversation, onCompanionPage])

  return (
    <div className="flex h-screen" style={{ animation: 'appIn 700ms ease-out 150ms forwards', opacity: 0 }}>
      <HistoryMirror />
      {journalOpen ? (
        <>
          <Sidebar away={inConversation} />
          <main ref={mainRef} tabIndex={-1} className={`${inConversation ? '' : 'app-main '}flex-1 flex flex-col overflow-hidden outline-none`}>
            <Outlet />
          </main>
          {!inConversation && <BottomNav />}
        </>
      ) : (
        <Launch onOpen={() => setJournalOpen(true)} />
      )}
    </div>
  )
}
