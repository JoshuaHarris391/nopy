import { useMediaQuery } from '../../hooks/useMediaQuery'

interface SettingsRowProps {
  label: React.ReactNode
  description?: React.ReactNode
  descriptionFont?: 'ui' | 'mono'
  children: React.ReactNode
}

/** A label with its control on the right, or below it in a window narrower than nopy's smallest (800px). */
export function SettingsRow({ label, description, descriptionFont = 'ui', children }: SettingsRowProps) {
  const stacked = useMediaQuery('(max-width: 799px)')
  return (
    <div
      style={{
        display: 'flex', justifyContent: 'space-between', padding: '10px 0',
        ...(stacked ? { flexDirection: 'column', alignItems: 'flex-start', gap: 8 } : { alignItems: 'center', gap: 24 }),
      }}
    >
      <div style={{ minWidth: 0, maxWidth: '100%' }}>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--manuscript)' }}>{label}</div>
        {description && (
          <div style={{
            fontFamily: descriptionFont === 'mono' ? 'var(--font-mono)' : 'var(--font-ui)',
            fontSize: 'var(--text-meta)',
            color: 'var(--sage-text)',
            marginTop: 2,
            overflowWrap: 'anywhere',
          }}>
            {description}
          </div>
        )}
      </div>
      {children && <div style={{ flexShrink: 0, maxWidth: '100%' }}>{children}</div>}
    </div>
  )
}
