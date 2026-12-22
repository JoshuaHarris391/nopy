import { useLayoutEffect, useRef } from 'react'
import { NotificationCard } from '../components/ui/NotificationCard'
import { useIndexingStore } from '../stores/indexingStore'
import { useProfileStore } from '../stores/profileStore'
import { useNotificationStore } from '../stores/notificationStore'

/**
 * The notices at the top right, under the page header: running work, results
 * and errors. The stack reports its height as `--notice-space`, and MainHeader
 * leaves that much room beneath itself, so a notice never lies on top of
 * something the writer needs. Errors come first, so they are never scrolled away.
 *
 * Both regions stay on the page while empty. Screen readers announce what is
 * added to a region they already know, and often miss one that arrives full.
 */
export function NoticeStack() {
  const indexingState = useIndexingStore((s) => s.state)
  const indexingProgress = useIndexingStore((s) => s.progress)
  const profileGenerating = useProfileStore((s) => s.generating)
  const profilePhase = useProfileStore((s) => s.phase)
  const profileProgress = useProfileStore((s) => s.progress)
  const notices = useNotificationStore((s) => s.items)
  const dismiss = useNotificationStore((s) => s.dismiss)

  const stackRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const stack = stackRef.current
    if (!stack) return
    const root = document.documentElement
    const report = () => root.style.setProperty('--notice-space', `${stack.offsetHeight}px`)
    report()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(report)
    observer.observe(stack)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--notice-space')
    }
  }, [])

  return (
    <div ref={stackRef} className="notice-stack">
      <div role="alert" aria-atomic="false">
        {notices.filter((n) => n.kind === 'error').map((n) => (
          <NotificationCard key={n.id} title={n.title} description={n.message} accent="error" onDismiss={() => dismiss(n.id)} />
        ))}
      </div>
      <div role="status" aria-atomic="false">
        {indexingState === 'running' && (
          <NotificationCard
            title="Indexing..."
            inProgress
            description={
              indexingProgress.total > 0
                ? `${indexingProgress.indexed} saved${indexingProgress.failed > 0 ? `, ${indexingProgress.failed} failed` : ''}`
                : undefined
            }
            progress={
              indexingProgress.total > 0
                ? { current: indexingProgress.current, total: indexingProgress.total, label: indexingProgress.title }
                : undefined
            }
          />
        )}
        {profileGenerating && (
          <NotificationCard
            title="Generating profile..."
            inProgress
            description={profilePhase || undefined}
            progress={
              profileProgress.total > 0
                ? { current: profileProgress.current, total: profileProgress.total, label: profileProgress.title }
                : undefined
            }
          />
        )}
        {notices.filter((n) => n.kind !== 'error').map((n) => (
          <NotificationCard
            key={n.id}
            title={n.title}
            description={n.message}
            accent={n.kind === 'success' ? 'success' : 'neutral'}
            onDismiss={() => dismiss(n.id)}
          />
        ))}
      </div>
    </div>
  )
}
