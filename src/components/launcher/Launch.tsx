import { useEffect, useRef, useState } from 'react'
import { JournalLauncher, type LaunchProblem } from './JournalLauncher'
import { NopyMark } from '../ui/NopyMark'
import { grantFsScope, journalPathExists } from '../../services/fs'
import { switchJournal } from '../../services/journalSwitch'
import { useSettingsStore } from '../../stores/settingsStore'
import type { RecentJournal } from '../../types/settings'

/** How long opening may take before nopy says that it is still at it. */
const SLOW_MS = 3000

/**
 * The journal nopy may open without asking: the only one it remembers, and
 * only if it is also the one last used. When the two disagree there is a
 * journal nopy does not know about, so it asks.
 */
function onlyJournal(): RecentJournal | null {
  const { recentJournals, journalPath } = useSettingsStore.getState()
  return recentJournals.length === 1 && recentJournals[0].path === journalPath ? recentJournals[0] : null
}

/**
 * What nopy shows from its start until a journal is open. It either opens the
 * only journal by itself or asks which one with the launcher. AppShell renders
 * no page meanwhile: opening clears every store before it reads the folder, so
 * a page here could show an earlier journal, or take words that are then lost.
 */
export function Launch({ onOpen }: { onOpen: () => void }) {
  const [journal] = useState(onlyJournal)
  const [problem, setProblem] = useState<LaunchProblem | null>(null)

  // React runs effects twice in development. The ref outlives the first run,
  // and nothing is undone in between, so the journal is opened once.
  const startedRef = useRef(false)
  useEffect(() => {
    if (!journal || startedRef.current) return
    startedRef.current = true
    void (async () => {
      const { path, name } = journal
      try {
        // Permission for the folder does not outlast a restart, and without it every folder looks missing.
        await grantFsScope(path)
        if (!(await journalPathExists(path))) {
          setProblem({
            missing: path,
            message: `nopy could not find the folder of "${name}". It may have been moved or renamed, or be on a disk that is not connected.`,
          })
          return
        }
        await switchJournal(path)
        onOpen()
      } catch (e) {
        setProblem({ missing: null, message: e instanceof Error ? e.message : `Could not open "${name}".` })
      }
    })()
  }, [journal, onOpen])

  if (journal && !problem) return <Opening name={journal.name} />
  return <JournalLauncher problem={problem} onChosen={onOpen} />
}

function Opening({ name }: { name: string }) {
  const [stage, setStage] = useState<'start' | 'opening' | 'slow'>('start')
  useEffect(() => {
    // The region has to be on the page before its words, or screen readers miss them.
    const announce = setTimeout(() => setStage('opening'), 100)
    const slow = setTimeout(() => setStage('slow'), SLOW_MS)
    return () => { clearTimeout(announce); clearTimeout(slow) }
  }, [])

  return (
    <div className="flex-1 flex flex-col items-center justify-center" style={{ gap: 20, padding: 24, background: 'var(--parchment)' }}>
      <NopyMark size={56} />
      {/* Keeps its line from the start, so the mark stays where it is when the words appear. */}
      <p
        role="status"
        style={{ minHeight: '1.6em', maxWidth: 480, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', lineHeight: 1.6, color: 'var(--sage-text)', textAlign: 'center', overflowWrap: 'anywhere' }}
      >
        {stage === 'opening' && <span className="sr-only">Opening {name}</span>}
        {stage === 'slow' && `Still opening ${name}…`}
      </p>
    </div>
  )
}
