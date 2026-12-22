import { format, isToday, isYesterday } from 'date-fns'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { useLocation, useParams, useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut'
import { useAutosave } from '../../hooks/useAutosave'
import { useAutoResizeTextarea } from '../../hooks/useAutoResizeTextarea'
import { useCancellableTask } from '../../hooks/useCancellableTask'
import { useJournalIndex } from '../../hooks/useJournalIndex'
import type { FlipDirection } from '../../hooks/usePageSwipe'
import { Check, Trash2, Loader2, FolderOpen } from 'lucide-react'
import { MainHeader } from '../ui/MainHeader'
import { MoodBar } from '../ui/MoodBar'
import { pageColumn } from '../ui/pageWidth'
import { DateTimePicker } from '../ui/DateTimePicker'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EditorToolbar, TEXT_SIZES } from './EditorToolbar'
import { EntryNav } from './EntryNav'
import { EntryPage } from './EntryPage'
import { TITLE_STYLE, bodyStyle } from './entryPageStyles'
import { PageCarousel, type PageCarouselHandle } from './PageCarousel'
import { PagePreview } from './PagePreview'
import { useChatStore } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { useJournalNavStore } from '../../stores/journalNavStore'
import { useNavigationStore, selectCanGoBack, selectPrevious, type NavigationState } from '../../stores/navigationStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { moodValueToLabel } from '../../utils/mood'
import { entryTitle } from '../../utils/entryTitle'
import { isLlmConfigured } from '../../services/llm'
import { hasFileSystem, revealEntryOnDisk } from '../../services/fs'
import { clearFailedSaveNotice, noticeFailedSave } from '../../services/pendingSaves'
import { getJournalIndex, getNeighbours, monthOf, monthPath } from '../../services/journalBooks'
import { conversationForEntry } from '../../services/conversationLinks'
import { labelForPath } from '../../services/routeLabels'
import type { JournalEntry, MoodScore } from '../../types/journal'

/** How long the page takes to settle after a turn: toolbar fade and textarea height glide. */
const PAGE_SETTLE_MS = 700

/** What the header calls the page: the day it belongs to. */
function dayName(iso: string): string {
  const date = new Date(iso)
  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'd MMMM yyyy')
}

const isMonthPage = (pathname: string) => /^\/journal\/books\/\d{4}\/\d{1,2}$/.test(pathname)

/**
 * Where leaving this entry goes. If the reader drilled in from somewhere in
 * the app (Index, a month, Insights, Chat), history Back returns them there
 * with that page's state intact. The one exception is a month other than the
 * entry's own: after flipping across a month boundary, "back to the journal"
 * means the month of the page now open, so that month is pushed instead.
 * With no in-app origin (a cold start on an entry) the month is the only
 * sensible destination.
 */
function resolveReturn(nav: NavigationState, month: string): { viaHistory: boolean; pathname: string } {
  const previous = selectPrevious(nav)
  if (selectCanGoBack(nav) && previous && (!isMonthPage(previous.pathname) || previous.pathname === month)) {
    return { viaHistory: true, pathname: previous.pathname }
  }
  return { viaHistory: false, pathname: month }
}

/**
 * One open page: what the writer sees, and which entry it belongs to. Every
 * page opened gets its own, so a save always writes the page it was asked to
 * write, whatever is on screen by the time it runs.
 */
interface Draft {
  id: string
  /** False until the first save adds the entry to the journal. */
  created: boolean
  title: string
  content: string
  moodValue: number | null
  /** True once the writer has touched the mood control, so a mood the indexer
   *  assigned is not re-saved as if a person had chosen it. */
  moodTouched: boolean
  createdAt: string
}

const blankDraft = (): Draft => ({
  id: crypto.randomUUID(), created: false,
  title: '', content: '', moodValue: null, moodTouched: false,
  createdAt: new Date().toISOString(),
})

const draftOf = (entry: JournalEntry): Draft => ({
  id: entry.id, created: true,
  title: entry.title, content: entry.content,
  moodValue: entry.mood?.value ?? null, moodTouched: false,
  createdAt: entry.createdAt,
})

const isBlank = (d: Draft) => !d.title.trim() && !d.content.trim() && d.moodValue == null

/** Where the address bar is right now, which can be ahead of what React has drawn. */
const historyStep = () => `${window.location.pathname} ${window.history.state?.key ?? ''}`

/** New pages left before they had an address of their own, and the entry each became. */
const leftNewPages = new Map<string, string>()

export function EntryEditor() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const entries = useJournalStore((s) => s.entries)
  const loaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)
  const addEntry = useJournalStore((s) => s.addEntry)
  const updateEntry = useJournalStore((s) => s.updateEntry)
  const deleteEntry = useJournalStore((s) => s.deleteEntry)
  const reindexEntryFn = useJournalStore((s) => s.reindexEntry)
  const lastError = useJournalStore((s) => s.lastError)
  const clearLastError = useJournalStore((s) => s.clearLastError)
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const privateMode = useSettingsStore((s) => s.privateMode)
  const index = useJournalIndex()
  const reindex = useCancellableTask<void>()
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const reindexReady = isLlmConfigured(llmConfig)

  // The route param is the single source of truth for which page is open.
  const currentId = id && id !== 'new' ? id : null
  const isNew = !currentId
  // Pressing New Entry on a new page asks for another one, at the same path.
  const pageKey = currentId ?? `new ${location.key}`
  // `draft` is what is drawn; `draftRef` is the same draft with every
  // keystroke in it already, for saves that cannot wait for a render.
  const [draft, setDraft] = useState(blankDraft)
  const draftRef = useRef(draft)
  const { title, content, moodValue, createdAt } = draft
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [textSizeIndex, setTextSizeIndex] = useState(3)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const { glideNextResize } = useAutoResizeTextarea(textareaRef, content, [textSizeIndex])
  // Which page the draft was opened for. Opening runs only when the route
  // moves to a different page, never on every store change.
  const openPageRef = useRef<string | null>(null)
  const openedAtRef = useRef('')
  const flippingRef = useRef(false)
  const carouselRef = useRef<PageCarouselHandle | null>(null)
  const titleRef = useRef<HTMLInputElement | null>(null)
  const leafRef = useRef<HTMLDivElement | null>(null)
  // Counts settled page turns. The toolbar is not part of the preview card,
  // so after a turn it remounts and fades in rather than popping.
  const [turns, setTurns] = useState(0)

  useEffect(() => {
    if (!loaded) loadEntries()
  }, [loaded, loadEntries])

  // Whether this entry has a conversation. The companion may not have been opened yet.
  const chatLoaded = useChatStore((s) => s.loaded)
  const loadSessionList = useChatStore((s) => s.loadSessionList)
  const hasConversation = useChatStore((s) => conversationForEntry(s.sessions, draft.id) !== null)
  useEffect(() => {
    if (!chatLoaded && !privateMode) void loadSessionList()
  }, [chatLoaded, privateMode, loadSessionList])

  /**
   * Save the open draft. It goes into the store before the first await, so
   * the words are safe, and visible to whatever opens next, even while the
   * file is still being written. When the editor is being left it only saves:
   * it must never navigate, or it would drag the writer back.
   */
  const persist = async ({ leaving }: { leaving: boolean }) => {
    const saved = draftRef.current
    if (!saved.created && isBlank(saved)) return
    const mood: MoodScore | null = saved.moodValue
      ? { value: saved.moodValue, label: moodValueToLabel(saved.moodValue) }
      : null
    const moodSource: JournalEntry['moodSource'] = saved.moodTouched ? 'writer' : null
    const text = { title: saved.title, content: saved.content, createdAt: saved.createdAt }

    if (!leaving) setSaving(true)
    try {
      if (saved.created) {
        await updateEntry(saved.id, saved.moodTouched ? { ...text, mood, moodSource } : text)
      } else {
        saved.created = true
        const adding = addEntry({
          id: saved.id,
          ...text,
          updatedAt: new Date().toISOString(),
          mood,
          moodSource,
          tags: [],
          summary: null,
          indexed: false,
          insight: null,
          indexVersion: 0,
          indexModel: null,
        })
        // The page now has an address of its own. The address bar can already
        // be elsewhere: a clicked link changes it before React takes this
        // page down.
        if (!leaving && historyStep() === openedAtRef.current) {
          navigate(`/journal/${saved.id}`, { replace: true })
        } else if (openPageRef.current) {
          leftNewPages.set(openPageRef.current, saved.id)
        }
        await adding
      }
      clearFailedSaveNotice(saved.id)
      if (!leaving && draftRef.current === saved) {
        setJustSaved(true)
        setTimeout(() => setJustSaved(false), 2000)
      }
    } catch (e) {
      console.error('[editor] Save failed:', e)
      // The error bar speaks for the entry on screen. For one already left, a
      // notice does, and the bar must not repeat it over another entry.
      if (leaving || window.location.pathname !== `/journal/${saved.id}`) {
        clearLastError()
        noticeFailedSave(saved.id, entryTitle(saved), e)
      } else {
        clearFailedSaveNotice(saved.id)
      }
      throw e
    } finally {
      if (!leaving) setSaving(false)
    }
  }

  const autosave = useAutosave(persist)

  const edit = (changes: Partial<Draft>) => {
    Object.assign(draftRef.current, changes)
    setDraft({ ...draftRef.current })
    autosave.markDirty()
    setJustSaved(false)
  }

  // Layout effect so a turned page never paints with the previous entry's text.
  useLayoutEffect(() => {
    if (openPageRef.current === pageKey) return
    // The first save of a new page gave it this address: same page, same draft.
    if (currentId === draftRef.current.id) { openPageRef.current = pageKey; return }

    // Whatever brought the writer here, the page being left is saved first.
    void autosave.flush({ leaving: true })
    if (currentId && !loaded) return
    // Back to a new page that has become an entry since: open the entry.
    const became = leftNewPages.get(pageKey)
    if (became && useJournalStore.getState().entries.some((e) => e.id === became)) {
      navigate(`/journal/${became}`, { replace: true })
      return
    }
    const entry = currentId ? useJournalStore.getState().entries.find((e) => e.id === currentId) : null
    // An address with no entry behind it is a blank page, until one turns up.
    const nextPage = currentId && !entry ? `missing ${pageKey}` : pageKey
    if (openPageRef.current === nextPage) return

    // A turned page's textarea glides to its new height, so any measurement
    // difference from the preview card settles smoothly instead of jolting.
    if (openPageRef.current !== null) glideNextResize(PAGE_SETTLE_MS)
    openPageRef.current = nextPage
    openedAtRef.current = historyStep()
    const next = entry ? draftOf(entry) : blankDraft()
    draftRef.current = next
    setDraft({ ...next })
    autosave.markClean()
    setSaving(false)
    setJustSaved(false)
    setShowDeleteConfirm(false)
    // A turned page starts at its top, matching the preview that glided in.
    if (leafRef.current) leafRef.current.scrollTop = 0
    // A new page is ready for the first word. An entry opened to be read gives
    // up the cursor left over from the page before it.
    if (!currentId) {
      textareaRef.current?.focus({ preventScroll: true })
    } else {
      textareaRef.current?.blur()
      titleRef.current?.blur()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey, currentId, entries, loaded, glideNextResize, navigate])

  const handleReindex = useCallback(() => {
    if (reindex.state === 'running') { reindex.abort(); return } // toggle = cancel
    if (!reindexReady) return
    reindex.run(async (_onProgress, signal) => {
      // Flush local edits first so the LLM indexes current content and
      // applyProcessedMetadata writes the up-to-date markdown to disk.
      await autosave.saveNow()
      const { id: entryId, created } = draftRef.current
      if (!created || signal.aborted) return
      await reindexEntryFn(entryId, llmConfig, signal)
      // The LLM may have assigned a mood; reflect it in the form.
      const fresh = useJournalStore.getState().entries.find((e) => e.id === entryId)
      if (fresh && draftRef.current.id === entryId) {
        draftRef.current.moodValue = fresh.mood?.value ?? null
        setDraft({ ...draftRef.current })
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reindex, reindexReady, llmConfig])

  useKeyboardShortcut('mod+s', () => { void autosave.saveNow() })

  const neighbours = currentId ? getNeighbours(index, currentId) : { olderId: null, newerId: null }

  /**
   * Turn the page. Edits are flushed first, neighbours are recomputed after
   * the flush (a date edit may have moved this entry), the carousel glides
   * to the neighbour's preview, and only then does the route change; the
   * editor hydrates the new entry under the preview and the track re-centres.
   * Navigation replaces history so flicking through twenty pages still
   * leaves a single Back to the month scroll.
   */
  const flip = useCallback(async (dir: FlipDirection) => {
    if (flippingRef.current) return
    const carousel = carouselRef.current
    if (!currentId || reindex.state === 'running') {
      carousel?.snap()
      return
    }
    flippingRef.current = true
    try {
      void autosave.flush()
      const fresh = getNeighbours(getJournalIndex(useJournalStore.getState().entries), currentId)
      const target = dir === 'next' ? fresh.newerId : fresh.olderId
      if (!target) {
        carousel?.snap()
        return
      }
      await carousel?.turn(dir)
      navigate(`/journal/${target}`, { replace: true })
      carousel?.settle()
      setTurns((n) => n + 1)
    } finally {
      flippingRef.current = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, reindex.state, navigate])

  useKeyboardShortcut('mod+[', () => { void flip('prev') })
  useKeyboardShortcut('mod+]', () => { void flip('next') })

  /** Leave for the month this entry lives in, optionally marking its card. */
  const leaveToMonth = useCallback((reveal: boolean) => {
    if (reveal) useJournalNavStore.getState().setRevealEntry(draftRef.current.id)
    navigate(monthPath(monthOf(createdAt)))
  }, [createdAt, navigate])

  /** Leave the editor: Back to where the reader came from, or the entry's month (see resolveReturn). */
  const returnFromEntry = useCallback((reveal: boolean) => {
    const month = monthPath(monthOf(createdAt))
    const target = resolveReturn(useNavigationStore.getState(), month)
    if (!target.viaHistory) {
      leaveToMonth(reveal)
      return
    }
    // Only the pages that list this entry know what to do with a reveal.
    if (reveal && (target.pathname === month || target.pathname === '/journal/list')) {
      useJournalNavStore.getState().setRevealEntry(draftRef.current.id)
    }
    navigate(-1)
  }, [createdAt, navigate, leaveToMonth])

  const handleDelete = useCallback(async () => {
    // Nothing typed before this may bring the entry back.
    autosave.markClean()
    await deleteEntry(draftRef.current.id)
    clearFailedSaveNotice(draftRef.current.id)
    returnFromEntry(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteEntry, returnFromEntry])

  const handleClose = useCallback(() => {
    // Not awaited: the words are already in the store, and a slow disk must
    // not hold the writer here.
    void autosave.flush({ leaving: true })
    if (!draftRef.current.created) {
      // Nothing was written: a blank page that was never saved.
      if (selectCanGoBack(useNavigationStore.getState())) navigate(-1)
      else navigate('/journal')
      return
    }
    returnFromEntry(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, returnFromEntry])

  // The header arrow names where it goes; the store is subscribed so the
  // label follows the mirror once it has recorded this page.
  const backTarget = useNavigationStore((s) => resolveReturn(s, monthPath(monthOf(createdAt))).pathname)
  const backLabel = labelForPath(backTarget)

  const handleTalk = useCallback(() => {
    // Not `leaving`: a new page gets its address first, so Back from the
    // conversation returns to the entry.
    void autosave.flush()
    navigate('/chat', { state: { talkAbout: draftRef.current.id } })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate])

  const wordCount = content.split(/\s+/).filter(Boolean).length
  const readTime = Math.max(1, Math.ceil(wordCount / 200))
  const currentEntry = currentId ? entries.find((e) => e.id === currentId) ?? null : null
  const indexed = currentEntry?.indexed ?? false
  const canReindex = !!currentEntry && content.trim().length > 0
  const olderEntry = neighbours.olderId ? entries.find((e) => e.id === neighbours.olderId) ?? null : null
  const newerEntry = neighbours.newerId ? entries.find((e) => e.id === neighbours.newerId) ?? null : null
  const neighbour = (e: JournalEntry | null) => (e ? { id: e.id, createdAt: e.createdAt } : null)

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <MainHeader width="reading" title={dayName(createdAt)} back={{ label: backLabel, onBack: handleClose }}>
        {saving && (
          <div className="flex items-center gap-1.5" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
            <Loader2 size={14} strokeWidth={2} className="animate-spin" />
            Saving
          </div>
        )}
        {justSaved && !saving && (
          <div className="flex items-center gap-1.5" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--green-text)' }}>
            <Check size={14} strokeWidth={2} />
            Saved
          </div>
        )}
        {!isNew && (
          <EntryNav
            prev={neighbour(olderEntry)}
            next={neighbour(newerEntry)}
            location={monthOf(createdAt)}
            disabled={reindex.state === 'running'}
            onPrev={() => { void flip('prev') }}
            onNext={() => { void flip('next') }}
          />
        )}
        {currentEntry && hasFileSystem() && (() => {
          const canReveal = !!currentEntry.sourceFilename
          return (
          <button
            onClick={() => { if (canReveal) void revealEntryOnDisk(currentEntry, useSettingsStore.getState().journalPath) }}
            aria-label="Show file location"
            title={canReveal ? 'Show this entry\'s file in Finder' : 'Save the entry to disk first'}
            disabled={!canReveal}
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 32, height: 32, borderRadius: 'var(--radius-sm)',
              background: 'transparent', border: 'none', color: 'var(--sage)',
              transition: 'all var(--transition-gentle)', opacity: canReveal ? 0.7 : 0.3,
              cursor: canReveal ? 'pointer' : 'not-allowed',
            }}
            onMouseEnter={(e) => { if (canReveal) e.currentTarget.style.opacity = '1' }}
            onMouseLeave={(e) => { if (canReveal) e.currentTarget.style.opacity = '0.7' }}
          >
            <FolderOpen size={16} strokeWidth={1.8} />
          </button>
          )
        })()}
        {currentEntry && (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="Delete entry"
            className="flex items-center justify-center cursor-pointer"
            style={{
              width: 32, height: 32, borderRadius: 'var(--radius-sm)',
              background: 'transparent', border: 'none', color: 'var(--soft-coral)',
              transition: 'all var(--transition-gentle)', opacity: 0.6,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.6')}
          >
            <Trash2 size={16} strokeWidth={1.8} />
          </button>
        )}
      </MainHeader>

      {lastError && (
        <div
          style={{
            padding: '10px calc(var(--page-gutter) + var(--scrollbar-room)) 10px var(--page-gutter)',
            background: 'color-mix(in srgb, var(--soft-coral) 12%, var(--parchment))',
            borderBottom: '1px solid color-mix(in srgb, var(--soft-coral) 30%, var(--stone))',
            fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--coral-text)',
          }}
        >
          <div className="flex items-center justify-between gap-4" style={pageColumn('reading')}>
            <span>{lastError}</span>
            <button
              onClick={clearLastError}
              className="cursor-pointer"
              style={{
                background: 'none', border: 'none', color: 'var(--coral-text)',
                fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', fontWeight: 500,
                textDecoration: 'underline', padding: '2px 8px',
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <PageCarousel
        ref={carouselRef}
        prev={olderEntry && <PagePreview entry={olderEntry} textSizeIndex={textSizeIndex} />}
        next={newerEntry && <PagePreview entry={newerEntry} textSizeIndex={textSizeIndex} />}
        enabled={!!currentId && !showDeleteConfirm}
        onSwipe={(dir) => { void flip(dir) }}
      >
        <EntryPage
          scrollRef={leafRef}
          footer={
            <EditorToolbar
              key={turns}
              fadeIn={turns > 0}
              wordCount={wordCount}
              readTime={readTime}
              textSizeIndex={textSizeIndex}
              onTextSizeChange={setTextSizeIndex}
              onTalk={handleTalk}
              canTalk={content.trim().length > 0}
              hasConversation={hasConversation}
              indexed={indexed}
              reindexState={reindex.state}
              canReindex={canReindex}
              reindexReady={reindexReady}
              onReindex={handleReindex}
              privateMode={privateMode}
            />
          }
        >
          <input
            ref={titleRef}
            type="text"
            aria-label="Entry title"
            value={title}
            onChange={(e) => edit({ title: e.target.value })}
            onKeyDown={(e) => {
              // Enter that picks a word in a Japanese or Chinese keyboard is not a new line.
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              textareaRef.current?.focus()
            }}
            placeholder="What's on your mind today?"
            style={{ ...TITLE_STYLE, transition: 'border-color var(--transition-gentle)', caretColor: 'var(--forest)' }}
            onFocus={(e) => (e.target.style.borderBottomColor = 'var(--amber)')}
            onBlur={(e) => (e.target.style.borderBottomColor = 'transparent')}
          />

          <MoodBar
            value={moodValue}
            onChange={(v) => edit({ moodValue: v, moodTouched: true })}
          />

          <div style={{ margin: '8px 0 28px' }}>
            <DateTimePicker
              value={createdAt}
              onChange={(iso) => edit({ createdAt: iso })}
            />
          </div>

          <textarea
            ref={textareaRef}
            aria-label="Entry body"
            value={content}
            onChange={(e) => {
              edit({ content: e.target.value })
              // Only auto-scroll when appending at the end. Editing mid-document
              // means the user has chosen a scroll position deliberately.
              const el = e.target
              const isAppending =
                el.selectionStart === el.value.length &&
                el.selectionEnd === el.value.length
              if (!isAppending) return
              requestAnimationFrame(() => {
                const scrollParent = leafRef.current
                if (!scrollParent) return
                const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 28
                const cursorY = el.offsetTop + el.scrollHeight - lineHeight
                const visibleBottom = scrollParent.scrollTop + scrollParent.clientHeight
                if (cursorY > visibleBottom - lineHeight * 2) {
                  scrollParent.scrollTop = cursorY - scrollParent.clientHeight + lineHeight * 3
                }
              })
            }}
            placeholder="Begin writing..."
            style={{ ...bodyStyle(TEXT_SIZES[textSizeIndex]), caretColor: 'var(--forest)' }}
          />
        </EntryPage>
      </PageCarousel>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete this entry?"
        body="This will permanently delete the entry from the app and remove the Markdown file from your journal folder. This cannot be undone."
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  )
}
