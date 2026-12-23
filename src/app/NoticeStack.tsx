import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { NotificationCard } from '../components/ui/NotificationCard'
import { useNotificationStore } from '../stores/notificationStore'

interface NoticeStackProps {
  /** The sidebar is open and has room for them. Otherwise they are at the top right, under the top of the page. */
  inSidebar?: boolean
  /** Shown below the notices, and not announced. */
  children?: ReactNode
}

/**
 * Results and errors. Errors come first, so they are never scrolled away.
 *
 * In the sidebar they take room from nothing but the sidebar. At the top right
 * the stack reports its height as `--notice-space`, and MainHeader, or the bar
 * of a conversation, leaves that much room beneath itself, so a notice never lies on top of something the
 * writer needs.
 *
 * Both regions stay on the page while empty. Screen readers announce what is
 * added to a region they already know, and often miss one that arrives full.
 * For the same reason the stack never moves in the document: `Sidebar` renders
 * it in one place, and only its styles change when the sidebar folds or is away. The time
 * a notice stays belongs to notificationStore, so that does not change either.
 */
export function NoticeStack({ inSidebar = false, children }: NoticeStackProps) {
  const notices = useNotificationStore((s) => s.items)
  const dismiss = useNotificationStore((s) => s.dismiss)

  const stackRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const stack = stackRef.current
    if (!stack || inSidebar) return
    const root = document.documentElement
    const report = () => root.style.setProperty('--notice-space', `${stack.offsetHeight}px`)
    report()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report)
    observer?.observe(stack)
    return () => {
      observer?.disconnect()
      root.style.removeProperty('--notice-space')
    }
  }, [inSidebar])

  return (
    <div ref={stackRef} className={inSidebar ? 'notice-stack notice-stack--sidebar' : 'notice-stack'}>
      <div role="alert" aria-atomic="false">
        {notices.filter((n) => n.kind === 'error').map((n) => (
          <NotificationCard key={n.id} title={n.title} description={n.message} accent="error" onDismiss={() => dismiss(n.id)} />
        ))}
      </div>
      <div role="status" aria-atomic="false">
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
      <div>{children}</div>
    </div>
  )
}
