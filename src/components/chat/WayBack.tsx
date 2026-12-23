import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { labelForPath } from '../../services/routeLabels'
import { ROOT_STATE, selectCanGoBack, selectPrevious, useNavigationStore } from '../../stores/navigationStore'

/**
 * The one way out of a conversation, in words: to the page the writer came
 * from. Opened with nothing before it, a conversation still has the way to the
 * companion's page, which takes its place and so does not lead back to it.
 */
export function WayBack() {
  const navigate = useNavigate()
  const canGoBack = useNavigationStore(selectCanGoBack)
  const previous = useNavigationStore(selectPrevious)
  const label = canGoBack && previous ? labelForPath(previous.pathname) : 'Conversations'

  return (
    <button
      type="button"
      aria-label={`Back to ${label}`}
      className="nopy-focus flex items-center cursor-pointer"
      onClick={() => { if (canGoBack) navigate(-1); else navigate('/chat', { replace: true, state: ROOT_STATE }) }}
      style={{
        // The room to press is around the words, which stand on the page's edge.
        gap: 8, minHeight: 32, padding: '0 8px', margin: '0 -8px', borderRadius: 'var(--radius-sm)', outlineOffset: -2,
        background: 'transparent', border: 'none', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--sage-text)',
      }}
    >
      <ArrowLeft size={16} strokeWidth={1.6} />
      {label}
    </button>
  )
}
