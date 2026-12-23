import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  closestCorners,
  pointerWithin,
  PointerSensor,
  useSensor,
  useSensors,
  MeasuringStrategy,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import { useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { ContextBudgetBar } from './ContextBudgetBar'
import { ContextShelf } from './ContextShelf'
import { ContextGrid } from './ContextGrid'
import { ContextCard, type CardActions } from './ContextCard'
import { NEW_NOTE } from './cardGrid'
import { ContextNoteEditor } from './ContextNoteEditor'
import { ContextItemViewer } from './ContextItemViewer'
import { fitPrompt } from './promptFit'
import { IndexLimitInput } from '../ui/IndexLimitInput'
import { useContextStore } from '../../stores/contextStore'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { useModelCatalogStore } from '../../stores/modelCatalogStore'
import { useNavigationStore, selectPrevious, ROOT_STATE } from '../../stores/navigationStore'
import { useProfileStore } from '../../stores/profileStore'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { useLocalModels } from '../../hooks/useLocalModels'
import { resolveContextItems } from '../../services/contextResolver'
import { renderProfileBlock, renderIndexBlock } from '../../services/contextAssembler'
import { getModelContextWindow, resolveHostedModelId } from '../../services/models'
import { getTherapyPrompt } from '../../services/prompts/therapists'
import type { ContextNote, ResolvedContextItem } from '../../types/context'

const sectionLabelStyle: React.CSSProperties = {
  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', fontWeight: 600, letterSpacing: '0.08em',
  textTransform: 'uppercase', color: 'var(--sage-text)', marginBottom: 10,
}

type Containers = { shelf: string[]; grid: string[] }

/**
 * Pointer-first collision detection: the drop target is whatever the cursor is
 * over, so dragging a card between the shelf and the grid follows the pointer
 * in both directions. Over neither, the pointer still chooses the group, the
 * one it is nearer to, and the card only its place in there. Were the card to
 * choose both, each move would shift the cards under it, the nearest one would
 * be in the other group, and it would go back and forth until React gave up.
 */
const collisionDetection: CollisionDetection = (args) => {
  const over = pointerWithin(args)
  const pointer = args.pointerCoordinates
  if (over.length > 0 || !pointer) return over

  const distanceTo = (group: keyof Containers) => {
    const rect = args.droppableRects.get(group)
    return rect ? Math.max(rect.top - pointer.y, pointer.y - rect.bottom, 0) : Infinity
  }
  const group = distanceTo('shelf') <= distanceTo('grid') ? 'shelf' : 'grid'
  return closestCorners({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => c.id === group || c.data.current?.sortable?.containerId === group),
  })
}

export function ContextView() {
  const navigate = useNavigate()
  const notes = useContextStore((s) => s.notes)
  const injection = useContextStore((s) => s.injection)
  const loaded = useContextStore((s) => s.loaded)
  const loadContext = useContextStore((s) => s.loadContext)
  const addNote = useContextStore((s) => s.addNote)
  const updateNote = useContextStore((s) => s.updateNote)
  const deleteNote = useContextStore((s) => s.deleteNote)
  const applyShelf = useContextStore((s) => s.applyShelf)

  const profile = useProfileStore((s) => s.profile)
  const profileLoaded = useProfileStore((s) => s.loaded)
  const loadProfile = useProfileStore((s) => s.loadProfile)
  const entries = useJournalStore((s) => s.entries)
  const journalLoaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)

  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const therapyType = useSettingsStore((s) => s.therapyType)
  const maxOutputTokens = useSettingsStore((s) => s.maxOutputTokens)
  const journalIndexLimit = useSettingsStore((s) => s.journalIndexLimit)
  const setJournalIndexLimit = useSettingsStore((s) => s.setJournalIndexLimit)
  const windowOverride = useSettingsStore((s) => s.modelContextWindowOverride)
  const localBaseUrl = useSettingsStore((s) => s.localBaseUrl)
  const { models: localModels } = useLocalModels(llmConfig.provider === 'local' ? localBaseUrl : '')
  const ensureCatalog = useModelCatalogStore((s) => s.ensure)
  const catalogWindows = useModelCatalogStore((s) => s.windows)
  const liveWindows = useModelCatalogStore((s) => s.liveWindows)

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingNote, setEditingNote] = useState<ContextNote | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  useEffect(() => { if (!loaded) loadContext() }, [loaded, loadContext])
  useEffect(() => { if (!profileLoaded) loadProfile() }, [profileLoaded, loadProfile])
  useEffect(() => { if (!journalLoaded) loadEntries() }, [journalLoaded, loadEntries])
  useEffect(() => { ensureCatalog() }, [ensureCatalog])

  const resolved = useMemo(
    () => resolveContextItems(notes, injection, profile, entries, journalIndexLimit),
    [notes, injection, profile, entries, journalIndexLimit],
  )
  const injectedItems = useMemo(() => resolved.filter((r) => r.injected), [resolved])
  const availableItems = useMemo(() => resolved.filter((r) => !r.injected), [resolved])

  const byId = useMemo(() => new Map(resolved.map((r) => [r.id, r])), [resolved])
  const derived = useMemo<Containers>(() => ({
    shelf: injectedItems.map((i) => i.id),
    grid: availableItems.filter((i) => i.available).map((i) => i.id),
  }), [injectedItems, availableItems])
  const staticItems = useMemo(() => availableItems.filter((i) => !i.available), [availableItems])

  // Live container state during a drag (so the shelf opens a gap); null when idle.
  const [override, setOverride] = useState<Containers | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeOrigin, setActiveOrigin] = useState<'shelf' | 'grid' | null>(null)
  const containers = override ?? derived

  // Real context window for the active hosted model: a provider-reported window
  // (Venice) wins, then the LiteLLM catalog. Undefined for local, which uses
  // its own native ping.
  const catalogWindow = useMemo(() => {
    if (llmConfig.provider === 'local') return undefined
    const id = resolveHostedModelId(llmConfig)
    const stripped = id.replace(/-\d{8}$/, '')
    return liveWindows[id] ?? liveWindows[stripped] ?? catalogWindows[id] ?? catalogWindows[stripped]
  }, [llmConfig, catalogWindows, liveWindows])

  const window = useMemo(
    () => getModelContextWindow(llmConfig, localModels, windowOverride, catalogWindow),
    [llmConfig, localModels, windowOverride, catalogWindow],
  )
  const fit = useMemo(
    () => fitPrompt({ resolved, profile, entries, systemPrompt: getTherapyPrompt(therapyType), window: window.tokens, maxOutputTokens, journalIndexLimit }),
    [resolved, profile, entries, therapyType, window, maxOutputTokens, journalIndexLimit],
  )

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const findContainer = (id: string): keyof Containers | null =>
    id === 'shelf' || id === 'grid' ? (id as keyof Containers)
      : containers.shelf.includes(id) ? 'shelf'
        : containers.grid.includes(id) ? 'grid'
          : null

  const handleDragStart = (e: DragStartEvent) => {
    const id = String(e.active.id)
    setActiveId(id)
    setActiveOrigin(findContainer(id))
    setOverride(derived)
  }

  const handleDragOver = (e: DragOverEvent) => {
    const { active, over } = e
    if (!over) return
    const a = String(active.id)
    const o = String(over.id)
    const ac = findContainer(a)
    const oc = findContainer(o)
    if (!ac || !oc || ac === oc) return
    setOverride((prev) => {
      const base = prev ?? derived
      const overItems = base[oc]
      const idx = overItems.indexOf(o)
      const insertAt = idx >= 0 ? idx : overItems.length
      return {
        ...base,
        [ac]: base[ac].filter((x) => x !== a),
        [oc]: [...overItems.slice(0, insertAt), a, ...overItems.slice(insertAt)],
      }
    })
  }

  const reset = () => { setOverride(null); setActiveId(null); setActiveOrigin(null) }

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    const a = String(active.id)
    const ac = findContainer(a)
    if (!over || !ac) { reset(); return }
    const o = String(over.id)
    const oc = findContainer(o)
    const base = override ?? derived
    let nextShelf = base.shelf
    if (oc) {
      const overItems = base[oc]
      const ai = overItems.indexOf(a)
      const oi = overItems.indexOf(o)
      const next = ai !== -1 && oi !== -1 && ai !== oi ? { ...base, [oc]: arrayMove(overItems, ai, oi) } : base
      nextShelf = next.shelf
    }
    applyShelf(nextShelf)
    reset()
  }

  const openNew = () => { setEditingNote(null); setEditorOpen(true) }
  const openEdit = (note: ContextNote) => { setEditingNote(note); setEditorOpen(true) }

  const handleSave = (data: { title: string; content: string; tags: string[] }) => {
    if (editingNote) {
      updateNote(editingNote.id, data)
    } else {
      const now = new Date().toISOString()
      addNote({ id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...data })
    }
    setEditorOpen(false)
    setEditingNote(null)
  }

  /** Where focus goes once the page has been drawn again, because the control that had it may be gone. */
  const focusNextRef = useRef<{ card: string; control: string } | null>(null)
  /** What a button just did, for a screen reader. */
  const [said, setSaid] = useState('')
  useEffect(() => {
    const next = focusNextRef.current
    if (!next) return
    focusNextRef.current = null
    const controls = [...document.querySelectorAll<HTMLElement>(`[data-control="${next.control}"]`)]
    controls.find((el) => el.closest<HTMLElement>('[data-card]')?.dataset.card === next.card)?.focus()
  })

  const titleOf = (id: string) => byId.get(id)?.title ?? ''
  /** The buttons on the cards end here, in the same store action as a drag. */
  const commit = (shelf: string[], card: string, control: string, words: string) => {
    focusNextRef.current = { card, control }
    setSaid(words)
    void applyShelf(shelf)
  }
  const actions: CardActions = {
    onOpen: (id) => {
      const note = notes.find((n) => n.id === id)
      if (note) openEdit(note)
      else setViewingId(id)
    },
    onRead: (id) => {
      const shelf = [...derived.shelf, id]
      commit(shelf, id, 'toggle', `${titleOf(id)} is now read, number ${shelf.length}.`)
    },
    onStopReading: (id) => {
      commit(derived.shelf.filter((x) => x !== id), id, 'toggle', `${titleOf(id)} is no longer read.`)
    },
    onMove: (id, by) => {
      const from = derived.shelf.indexOf(id)
      const to = from + by
      commit(arrayMove(derived.shelf, from, to), id, by < 0 ? 'earlier' : 'later', `${titleOf(id)} is now number ${to + 1} of ${derived.shelf.length}.`)
    },
    onDelete: setDeleteId,
  }

  const confirmDelete = () => {
    if (!deleteId) return
    const at = derived.grid.indexOf(deleteId)
    focusNextRef.current = { card: derived.grid[at + 1] ?? derived.grid[at - 1] ?? NEW_NOTE, control: 'open' }
    setSaid(`${titleOf(deleteId)} was deleted.`)
    void deleteNote(deleteId)
    setDeleteId(null)
  }

  // Straight back when that is where the reader came from, so it is as they left it.
  const previous = useNavigationStore(selectPrevious)
  const cameFromConversation = !!previous?.pathname.startsWith('/chat/')
  const toCompanion = () => {
    if (cameFromConversation || previous?.pathname === '/chat') navigate(-1)
    else navigate('/chat', { state: ROOT_STATE })
  }

  const itemsFor = (ids: string[]) => ids.map((id) => byId.get(id)).filter((x): x is ResolvedContextItem => !!x)
  const activeItem = activeId ? byId.get(activeId) : null
  const viewing = viewingId ? byId.get(viewingId) : null
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded)

  return (
    <>
      <MainHeader width="wide" title="What nopy reads" back={{ label: cameFromConversation ? 'the conversation' : 'the companion', onBack: toCompanion }}>
        <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
      </MainHeader>

      <PageBody width="wide" scrollRef={scrollRef} onScroll={onScroll}>
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--manuscript)', marginBottom: 20 }}>
          The companion reads these before it replies, in this order.
        </p>
        <ContextBudgetBar
          fit={fit}
          leftOut={injectedItems.filter((i) => fit.leftOut.has(i.id)).map((i) => i.title)}
          estimated={window.source === 'default'}
        />

        <p role="status" className="sr-only">{said}</p>

        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={reset}
        >
          <section aria-labelledby="context-reads" style={{ marginTop: 20 }}>
            <h3 id="context-reads" style={sectionLabelStyle}>Reads</h3>
            <ContextShelf items={itemsFor(containers.shelf)} leftOut={fit.leftOut} actions={actions} />
          </section>

          <section aria-labelledby="context-not-read" style={{ marginTop: 28 }}>
            <h3 id="context-not-read" style={sectionLabelStyle}>Not read</h3>
            <ContextGrid draggable={itemsFor(containers.grid)} staticItems={staticItems} onNewNote={openNew} actions={actions} />
          </section>

          <DragOverlay>
            {activeItem && (
              <div style={{ cursor: 'grabbing' }}>
                <ContextCard item={activeItem} place={activeOrigin === 'shelf' ? containers.shelf.indexOf(activeItem.id) + 1 : undefined} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </PageBody>

      {editorOpen && (
        <ContextNoteEditor
          key={editingNote?.id ?? 'new'}
          note={editingNote}
          onSave={handleSave}
          onClose={() => { setEditorOpen(false); setEditingNote(null) }}
        />
      )}

      {viewing && (
        <ContextItemViewer
          title={viewing.title}
          markdown={viewing.kind === 'index' ? renderIndexBlock(entries, journalIndexLimit) : renderProfileBlock(profile)}
          fullPageLabel={viewing.kind === 'index' ? 'All entries' : 'Open Profile'}
          control={viewing.kind === 'index' ? <IndexLimitInput value={journalIndexLimit} onChange={setJournalIndexLimit} /> : undefined}
          onOpenFull={() => navigate(viewing.kind === 'index' ? '/journal/list' : '/profile')}
          onClose={() => setViewingId(null)}
        />
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete note?"
        body="This permanently removes the note and its file on disk. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </>
  )
}
