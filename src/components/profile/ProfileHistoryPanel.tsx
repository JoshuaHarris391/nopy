import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Trash2, Check } from 'lucide-react'
import { format } from 'date-fns'
import { useProfileStore } from '../../stores/profileStore'
import { describeScope } from '../../services/entryRecords'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import type { ProfileVersionMeta } from '../../types/profile'

const pill: React.CSSProperties = {
  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', padding: '1px 7px', borderRadius: 10,
  background: 'var(--warm-cream)', border: '1px solid var(--stone)', color: 'var(--bark-text)', whiteSpace: 'nowrap',
}

const BOTTOM_CORNERS = '0 0 var(--radius-surface) var(--radius-surface)'

function versionLabel(v: ProfileVersionMeta, all: ProfileVersionMeta[]): string {
  if (!v.isRevision) return 'Started fresh'
  const base = v.basedOn ? all.find((x) => x.id === v.basedOn) : null
  return base ? `Revision of ${format(new Date(base.createdAt), 'd MMM yyyy')}` : 'Revision'
}

/**
 * Every generated profile, newest first. Closed until asked for, so that a long
 * history does not stand between the page and its profile. The selected version is the one the
 * Profile page shows and the companion reads; any other can be put in use, or
 * deleted after a confirmation. The one in use can go when it is the only one.
 */
export function ProfileHistoryPanel({ onRemoveLast }: { onRemoveLast: () => void }) {
  const versions = useProfileStore((s) => s.versions)
  const selectedId = useProfileStore((s) => s.profile?.id ?? null)
  const generating = useProfileStore((s) => s.generating && !s.ending)
  const selectVersion = useProfileStore((s) => s.selectVersion)
  const deleteVersion = useProfileStore((s) => s.deleteVersion)
  const [open, setOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ProfileVersionMeta | null>(null)

  // The buttons in a row go away when it is put in use or deleted. The keyboard
  // then moves to the row it is now about.
  const rowsRef = useRef(new Map<string, HTMLLIElement>())
  const focusRowRef = useRef<string | null>(null)
  useEffect(() => {
    if (!focusRowRef.current) return
    rowsRef.current.get(focusRowRef.current)?.focus()
    focusRowRef.current = null
  }, [versions, selectedId])

  if (versions.length === 0) return null

  const use = (id: string) => {
    focusRowRef.current = id
    void selectVersion(id)
  }
  const remove = (id: string) => {
    if (versions.length === 1) onRemoveLast()
    const at = versions.findIndex((v) => v.id === id)
    focusRowRef.current = (versions[at + 1] ?? versions[at - 1])?.id ?? null
    void deleteVersion(id)
  }

  return (
    <div data-testid="profile-history" style={{ marginBottom: 28 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'var(--warm-cream)', border: '1px solid var(--stone)',
          // Open, the list hangs from it, and the two are one panel.
          borderRadius: open ? 'var(--radius-surface) var(--radius-surface) 0 0' : 'var(--radius-surface)',
          padding: '8px 12px', cursor: 'pointer', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--ink)',
        }}
      >
        <span>Profiles ({versions.length})</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--sage-text)', fontSize: 'var(--text-meta)' }}>
          The companion reads the one in use
          <ChevronDown size={16} style={{ transition: 'transform 200ms ease-out', transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }} />
        </span>
      </button>

      {open && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, border: '1px solid var(--stone)', borderTop: 'none', borderRadius: BOTTOM_CORNERS }}>
          {versions.map((v, i) => {
            const selected = v.id === selectedId
            return (
              <li
                key={v.id}
                ref={(row) => { if (row) rowsRef.current.set(v.id, row); else rowsRef.current.delete(v.id) }}
                tabIndex={-1}
                data-testid="history-row"
                data-selected={selected ? 'true' : 'false'}
                className="nopy-focus flex flex-wrap items-center gap-2"
                style={{
                  padding: '10px 12px', borderTop: '1px solid var(--stone)',
                  borderRadius: i === versions.length - 1 ? BOTTOM_CORNERS : undefined,
                  background: selected ? 'rgba(91, 127, 94, 0.08)' : 'transparent',
                  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--manuscript)',
                }}
              >
                <span style={{ fontWeight: 500, color: 'var(--ink)', minWidth: 150 }}>
                  {format(new Date(v.createdAt), 'd MMM yyyy, HH:mm')}
                </span>
                <span style={pill}>{versionLabel(v, versions)}</span>
                <span style={pill}>{v.entriesAnalyzed} {v.entriesAnalyzed === 1 ? 'entry' : 'entries'}</span>
                <span style={pill}>{describeScope(v.scope)}</span>
                {v.hasFullProfile && <span style={pill}>full profile</span>}
                <span style={{ flex: 1 }} />
                {selected ? (
                  <span data-testid="history-in-use" style={{ ...pill, background: 'var(--forest)', color: 'var(--on-accent)', border: '1px solid var(--forest)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Check size={11} strokeWidth={2.5} /> In use
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid="history-use"
                    disabled={generating}
                    onClick={() => use(v.id)}
                    style={{ ...pill, cursor: generating ? 'not-allowed' : 'pointer', padding: '3px 10px', fontSize: 'var(--text-meta)' }}
                  >
                    Use
                  </button>
                )}
                {(!selected || versions.length === 1) && (
                  <button
                    type="button"
                    data-testid="history-delete"
                    aria-label={`Delete profile from ${format(new Date(v.createdAt), 'd MMM yyyy')}`}
                    disabled={generating}
                    onClick={() => setPendingDelete(v)}
                    style={{ background: 'none', border: 'none', cursor: generating ? 'not-allowed' : 'pointer', color: 'var(--sage)', padding: 4, display: 'inline-flex' }}
                  >
                    <Trash2 size={14} strokeWidth={1.8} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this profile?"
        body={pendingDelete ? `The profile generated on ${format(new Date(pendingDelete.createdAt), 'd MMM yyyy, HH:mm')} will be removed permanently.${versions.length === 1 ? ' You will have no profile until you write another.' : ''}` : ''}
        onConfirm={() => { if (pendingDelete) remove(pendingDelete.id); setPendingDelete(null) }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
