import { useState, useEffect } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { BookOpen, MessageCircle, Layers, Target, List, BarChart3, Settings, ChevronsLeft, ChevronsRight, Lock } from 'lucide-react'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { ROOT_STATE } from '../../stores/navigationStore'
import { isLlmConfigured } from '../../services/llm'
import type { LlmProvider } from '../../types/settings'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import nopyLogo from '../../assets/nopy_logo_v2_detail.png'
import nopyLogoDark from '../../assets/nopy_logo_v2_detail_white.png'

const navItems = [
  { to: '/journal', icon: BookOpen, label: 'Journal', section: 'Reflect' },
  { to: '/chat', icon: MessageCircle, label: 'Chat', section: 'Understand' },
  { to: '/context', icon: Layers, label: 'Context', section: 'Understand' },
  { to: '/profile', icon: Target, label: 'Profile', section: 'Understand' },
  { to: '/insights', icon: BarChart3, label: 'Insights', section: 'Understand' },
  { to: '/index', icon: List, label: 'Index', section: 'Understand' },
]

const sections = ['Reflect', 'Understand']

export function Sidebar() {
  const collapsed = useSettingsStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useSettingsStore((s) => s.toggleSidebar)
  const setSidebarCollapsed = useSettingsStore((s) => s.setSidebarCollapsed)
  const privateMode = useSettingsStore((s) => s.privateMode)
  const theme = useSettingsStore((s) => s.theme)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const isDark = theme === 'dark' || (theme === 'system' && systemDark)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  // Auto-collapse below 1024px. One-way: going narrow collapses, going wide
  // never auto-expands (the user may have collapsed it deliberately).
  const isNarrow = useMediaQuery('(max-width: 1023px)')
  useEffect(() => {
    if (isNarrow) setSidebarCollapsed(true)
  }, [isNarrow, setSidebarCollapsed])

  const transition = reducedMotion ? 'none' : 'width 300ms ease-in-out, min-width 300ms ease-in-out'

  return (
    <aside
      className="hidden md:flex flex-col flex-shrink-0 border-r z-10"
      style={{
        width: collapsed ? 64 : 'var(--sidebar-width)',
        minWidth: collapsed ? 64 : 'var(--sidebar-width)',
        background: 'var(--warm-cream)',
        borderColor: 'var(--stone)',
        transition,
      }}
    >
      {/* Brand */}
      <div
        className="flex items-center flex-shrink-0 border-b"
        style={{
          padding: collapsed ? '0 16px' : '0 16px',
          height: 64,
          borderColor: 'var(--stone)',
          justifyContent: collapsed ? 'center' : 'flex-start',
        }}
      >
        {collapsed ? (
          <img
            src={isDark ? nopyLogoDark : nopyLogo}
            alt="nopy"
            style={{
              width: 28,
              height: 28,
              objectFit: 'contain',
            }}
          />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img
              src={isDark ? nopyLogoDark : nopyLogo}
              alt="nopy"
              style={{
                width: 28,
                height: 28,
                objectFit: 'contain',
              }}
            />
            <h1
              style={{
                fontFamily: 'var(--font-title)',
                fontSize: 32,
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
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden" style={{ padding: '8px 0' }}>
        {sections.map((section, sectionIndex) => {
          // Private mode keeps only the Reflect section; the Understand section
          // and its divider drop out via the empty check below.
          const items = navItems.filter(
            (item) => item.section === section && (!privateMode || item.section === 'Reflect'),
          )
          if (items.length === 0) return null
          return (
            <div key={section}>
              {/* Section divider (not first) */}
              {sectionIndex > 0 && (
                <div
                  style={{
                    height: 1,
                    background: 'var(--stone)',
                    margin: '16px 16px',
                  }}
                />
              )}

              {/* Section label */}
              {!collapsed && (
                <div
                  style={{
                    fontFamily: 'var(--font-ui)',
                    fontSize: 11,
                    fontWeight: 500,
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    color: 'var(--sage)',
                    padding: '0 16px 8px',
                  }}
                >
                  {section}
                </div>
              )}

              {/* Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: collapsed ? '0 8px' : '0 8px' }}>
                {items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavItem
                      key={item.to}
                      to={item.to}
                      icon={Icon}
                      label={item.label}
                      collapsed={collapsed}
                      reducedMotion={reducedMotion}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Footer */}
      <div
        className="border-t flex"
        style={{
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
      </div>
    </aside>
  )
}

function NavItem({
  to,
  icon: Icon,
  label,
  collapsed,
  reducedMotion,
}: {
  to: string
  icon: React.ElementType
  label: string
  collapsed: boolean
  reducedMotion: boolean
}) {
  const [hovered, setHovered] = useState(false)
  const hoverTransition = reducedMotion ? 'none' : 'background 200ms ease-out, color 200ms ease-out'

  return (
    <NavLink
      to={to}
      state={ROOT_STATE}
      end={to === '/'}
      className="flex items-center no-underline select-none cursor-pointer"
      style={({ isActive }) => ({
        gap: collapsed ? 0 : 12,
        justifyContent: collapsed ? 'center' : 'flex-start',
        padding: '8px 16px',
        borderRadius: 'var(--radius-sm)',
        borderLeft: `3px solid ${isActive ? 'var(--forest)' : 'transparent'}`,
        background: isActive || hovered ? 'var(--parchment)' : 'transparent',
        fontFamily: 'var(--font-ui)',
        fontSize: 14,
        color: isActive ? 'var(--ink)' : 'var(--manuscript)',
        fontWeight: isActive ? 500 : 400,
        transition: hoverTransition,
      })}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {({ isActive }) => (
        <>
          <Icon
            size={20}
            strokeWidth={1.5}
            style={{
              flexShrink: 0,
              color: isActive || hovered ? 'var(--forest)' : 'var(--sage)',
              transition: reducedMotion ? 'none' : 'color 200ms ease-out',
            }}
          />
          {!collapsed && <span>{label}</span>}
        </>
      )}
    </NavLink>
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
        fontSize: 13,
        lineHeight: 1.25,
        color: hovered ? 'var(--forest)' : 'var(--sage)',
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
