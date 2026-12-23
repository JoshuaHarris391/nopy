import { Link, useLocation } from 'react-router-dom'
import { Settings } from 'lucide-react'
import { useSettingsStore } from '../../stores/settingsStore'
import { ROOT_STATE } from '../../stores/navigationStore'
import { isCurrent, navGroups } from './navItems'

/** The pages in windows under 768px, where there is no sidebar. AppShell ends every page above it. */
export function BottomNav() {
  const privateMode = useSettingsStore((s) => s.privateMode)
  const { pathname } = useLocation()
  const items = [...navGroups(privateMode).flatMap((g) => g.items), { to: '/settings', icon: Settings, label: 'Settings' }]

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 flex items-center justify-around border-t z-20"
      style={{
        height: 'var(--bottom-bar)',
        background: 'var(--warm-cream)',
        borderColor: 'var(--stone)',
      }}
    >
      {items.map(({ to, icon: Icon, label }) => {
        const current = isCurrent(to, pathname)
        return (
          <Link
            key={to}
            to={to}
            state={ROOT_STATE}
            aria-current={current ? 'page' : undefined}
            className="flex flex-col items-center gap-1 no-underline"
            style={{
              color: current ? 'var(--ink)' : 'var(--sage-text)',
              fontFamily: 'var(--font-ui)',
              fontSize: 'var(--text-meta)',
              fontWeight: current ? 600 : 400,
            }}
          >
            <Icon size={20} strokeWidth={1.8} />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
