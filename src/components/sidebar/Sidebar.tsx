import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { Settings, ChevronsLeft, ChevronsRight, Lock } from 'lucide-react'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { ROOT_STATE } from '../../stores/navigationStore'
import { isLlmConfigured } from '../../services/llm'
import type { LlmProvider } from '../../types/settings'
import { useFold } from '../../hooks/useFold'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { NoticeStack } from '../../app/NoticeStack'
import { NopyMark } from '../ui/NopyMark'
import { RunningWorkCards, RunningWorkRings, RunningWorkRows } from './RunningWorkList'
import { isCurrent, navGroups, type NavItem as Item } from './navItems'
import { useRunningWork } from './useRunningWork'

/** Under this width there is a bar at the bottom of the window and no sidebar. The same as `md:` and `.sidebar`. */
const NO_SIDEBAR = '(max-width: 767px)'

/**
 * The pages, what nopy has to say, what it is doing, and what the companion
 * runs on. It is rendered at every width and on every page: under 768px, and
 * while it is away, only its notices show.
 */
export function Sidebar({ away = false }: {
  /** The page has the window to itself. Folding, and what is remembered of it, stay as they are. */
  away?: boolean
}) {
  const rememberedCollapsed = useSettingsStore((s) => s.sidebarCollapsed)
  const setSidebarCollapsed = useSettingsStore((s) => s.setSidebarCollapsed)
  const { folded: collapsed, setFolded } = useFold(rememberedCollapsed, setSidebarCollapsed)
  const toggleSidebar = () => {
    togglePressed.current = true
    setFolded(!collapsed)
  }
  const privateMode = useSettingsStore((s) => s.privateMode)
  const { pathname } = useLocation()
  // Folding swaps the footer, which would leave focus on nothing.
  const toggleRef = useRef<HTMLButtonElement>(null)
  const togglePressed = useRef(false)
  useEffect(() => {
    if (togglePressed.current) toggleRef.current?.focus()
    togglePressed.current = false
  }, [collapsed])
  const noSidebar = useMediaQuery(NO_SIDEBAR)
  const work = useRunningWork()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const transition = reducedMotion ? 'none' : 'width 300ms ease-in-out, min-width 300ms ease-in-out'

  return (
    <aside
      className={away ? 'sidebar sidebar--away' : 'sidebar'}
      tabIndex={-1}
      style={{
        width: collapsed ? 64 : 'var(--sidebar-width)',
        minWidth: collapsed ? 64 : 'var(--sidebar-width)',
        transition,
      }}
    >
      {/* Brand */}
      {!away && <div
        className="flex items-center flex-shrink-0 border-b"
        style={{
          padding: collapsed ? '0 16px' : '0 16px',
          height: 64,
          borderColor: 'var(--stone)',
          justifyContent: collapsed ? 'center' : 'flex-start',
        }}
      >
        {collapsed ? (
          <NopyMark size={28} />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <NopyMark size={28} />
            <h1
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: 'var(--text-h1)',
                fontWeight: 700,
                color: 'var(--ink)',
                letterSpacing: '-0.02em',
                lineHeight: 1,
                margin: 0,
              }}
            >
              nopy
            </h1>
          </div>
        )}
      </div>}

      {/* Nav */}
      {!away && <nav className="sidebar-pages">
        {navGroups(privateMode).map((group, i) => (
          <div key={group.name}>
            {i > 0 && <div className="sidebar-divider" />}
            {!collapsed && (
              <div
                className="sidebar-group-name"
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--text-meta)',
                  fontWeight: 500,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  color: 'var(--sage-text)',
                }}
              >
                {group.name}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 8px' }}>
              {group.items.map((item) => (
                <NavItem key={item.to} {...item} current={isCurrent(item.to, pathname)} collapsed={collapsed} reducedMotion={reducedMotion} />
              ))}
            </div>
          </div>
        ))}
      </nav>}

      <NoticeStack inSidebar={!collapsed && !noSidebar && !away}>
        {noSidebar && !away && <RunningWorkCards work={work} />}
      </NoticeStack>
      {!noSidebar && !away && (collapsed ? <RunningWorkRings work={work} /> : <RunningWorkRows work={work} />)}

      {/* Footer */}
      {!away && <div
        className="border-t flex"
        style={{
          flexShrink: 0,
          padding: '16px',
          borderColor: 'var(--stone)',
          flexDirection: collapsed ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: collapsed ? 6 : 0,
        }}
      >
        {collapsed ? (
          <>
            {privateMode && (
              <Lock size={12} strokeWidth={1.8} aria-label="Private mode on" style={{ color: 'var(--forest)' }} />
            )}
            <SettingsCogButton reducedMotion={reducedMotion} folded />
            <button
              ref={toggleRef}
              onClick={toggleSidebar}
              aria-label="Expand sidebar"
              className="flex items-center justify-center cursor-pointer"
              style={{
                width: 28,
                height: 28,
                borderRadius: 'var(--radius-sm)',
                background: 'transparent',
                border: 'none',
                color: 'var(--icon-muted)',
                transition: reducedMotion ? 'none' : 'color 200ms ease-out',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--forest)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--icon-muted)')}
            >
              <ChevronsRight size={16} strokeWidth={1.5} />
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center" style={{ gap: 10 }}>
              <SettingsCogButton reducedMotion={reducedMotion} />
              <div
                aria-hidden
                style={{
                  width: 1,
                  height: 14,
                  background: 'var(--stone)',
                  flexShrink: 0,
                }}
              />
              <StatusLink reducedMotion={reducedMotion} />
            </div>
            <button
              ref={toggleRef}
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="flex items-center justify-center cursor-pointer"
              style={{
                width: 28,
                height: 28,
                borderRadius: 'var(--radius-sm)',
                background: 'transparent',
                border: 'none',
                color: 'var(--icon-muted)',
                transition: reducedMotion ? 'none' : 'color 200ms ease-out',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--forest)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--icon-muted)')}
            >
              <ChevronsLeft size={16} strokeWidth={1.5} />
            </button>
          </>
        )}
      </div>}
    </aside>
  )
}

function NavItem({
  to,
  icon: Icon,
  label,
  current,
  collapsed,
  reducedMotion,
}: Item & { current: boolean; collapsed: boolean; reducedMotion: boolean }) {
  const [hovered, setHovered] = useState(false)

  return (
    <Link
      to={to}
      state={ROOT_STATE}
      aria-current={current ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className="sidebar-item flex items-center no-underline select-none cursor-pointer"
      style={{
        gap: collapsed ? 0 : 12,
        justifyContent: collapsed ? 'center' : 'flex-start',
        borderRadius: 'var(--radius-sm)',
        borderLeft: `3px solid ${current ? 'var(--forest)' : 'transparent'}`,
        background: current || hovered ? 'var(--parchment)' : 'transparent',
        fontFamily: 'var(--font-ui)',
        fontSize: 'var(--text-ui)',
        color: current ? 'var(--ink)' : 'var(--manuscript)',
        fontWeight: current ? 500 : 400,
        transition: reducedMotion ? 'none' : 'background 200ms ease-out, color 200ms ease-out',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Icon
        size={20}
        strokeWidth={1.5}
        style={{
          flexShrink: 0,
          color: current || hovered ? 'var(--forest)' : 'var(--sage)',
          transition: reducedMotion ? 'none' : 'color 200ms ease-out',
        }}
      />
      {!collapsed && <span>{label}</span>}
    </Link>
  )
}

/** The provider as the status line names it: what is set up, not a claim that it answers. */
const PROVIDER_NAMES: Record<LlmProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  venice: 'Venice',
  local: 'Local model',
}

/** What the companion runs on, in a word or two, for the status line and its folded stand-in. */
function useCompanionStatus() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const privateMode = useSettingsStore((s) => s.privateMode)
  const ready = isLlmConfigured(llmConfig)
  const status = privateMode ? 'Private' : ready ? PROVIDER_NAMES[llmConfig.provider] : 'Companion not set up'
  return { status, ready, privateMode }
}

/** Folded, there is no room for the status line, so the icon's tooltip carries its words. */
function SettingsCogButton({ reducedMotion, folded = false }: { reducedMotion: boolean; folded?: boolean }) {
  const { status } = useCompanionStatus()
  const [hovered, setHovered] = useState(false)
  return (
    <NavLink
      to="/settings"
      state={ROOT_STATE}
      aria-label="Settings"
      title={folded ? `Settings: ${status}` : undefined}
      className="flex items-center justify-center no-underline cursor-pointer"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={({ isActive }) => ({
        width: 28,
        height: 28,
        flexShrink: 0,
        borderRadius: 'var(--radius-sm)',
        background: 'transparent',
        color: isActive || hovered ? 'var(--forest)' : 'var(--icon-muted)',
        transition: reducedMotion ? 'none' : 'color 200ms ease-out',
      })}
    >
      <Settings size={16} strokeWidth={1.5} />
    </NavLink>
  )
}

/** The status line, linking to the settings that change what it says. */
function StatusLink({ reducedMotion }: { reducedMotion: boolean }) {
  const { status, ready, privateMode } = useCompanionStatus()
  const [hovered, setHovered] = useState(false)
  return (
    <Link
      to={privateMode ? '/settings#private-mode' : '/settings#provider'}
      state={ROOT_STATE}
      aria-label={`${status}, ${privateMode ? 'private mode settings' : 'AI provider settings'}`}
      className="nopy-focus flex items-center no-underline cursor-pointer"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        gap: 6,
        minHeight: 28,
        borderRadius: 'var(--radius-sm)',
        fontFamily: 'var(--font-ui)',
        fontSize: 'var(--text-label)',
        lineHeight: 1.25,
        color: hovered ? 'var(--forest-text)' : 'var(--sage-text)',
        transition: reducedMotion ? 'none' : 'color 200ms ease-out',
      }}
    >
      {privateMode ? (
        <Lock size={12} strokeWidth={1.8} style={{ color: 'var(--forest)', flexShrink: 0 }} />
      ) : (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: ready ? 'var(--gentle-green)' : 'var(--soft-coral)',
            flexShrink: 0,
          }}
        />
      )}
      <span style={{ textWrap: 'balance' }}>{status}</span>
    </Link>
  )
}
