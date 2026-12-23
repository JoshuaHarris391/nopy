import { ProfileSection } from '../ui/ProfileSection'
import type { PsychologicalProfile } from '../../types/profile'

/** The profile in short: its summary, then the themes, strengths and patterns as lists. */
export function ProfileOverview({ profile }: { profile: PsychologicalProfile }) {
  return (
    <>
      {/* Summary */}
      <div style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-title)', fontWeight: 500, color: 'var(--ink)', marginBottom: 16 }}>
        Summary
      </div>
      <div
        style={{
          fontFamily: 'var(--font-agent)',
          fontSize: 'var(--text-body)',
          lineHeight: 1.8,
          color: 'var(--manuscript)',
          padding: '22px 26px',
          background: 'var(--warm-cream)',
          borderRadius: '0 var(--radius-surface) var(--radius-surface) 0',
          borderLeft: '3px solid var(--amber)',
          marginBottom: 32,
          fontStyle: 'italic',
          fontWeight: 400,
        }}
      >
        {profile.summary}
      </div>

      {/* Themes */}
      {profile.themes.length > 0 && (
        <ProfileSection title="Recurring Themes">
          <div className="flex flex-wrap gap-2">
            {profile.themes.map((theme, i) => (
              <span
                key={theme.theme}
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--text-label)',
                  padding: '5px 13px',
                  background: i < 2 ? 'var(--bark-fill)' : 'var(--warm-cream)',
                  border: i < 2 ? '1px solid var(--bark-fill)' : '1px solid var(--stone)',
                  borderRadius: 20,
                  color: i < 2 ? 'var(--on-accent)' : 'var(--bark-text)',
                  fontWeight: 500,
                  cursor: 'default',
                  transition: 'all var(--transition-gentle)',
                }}
              >
                {theme.theme}
              </span>
            ))}
          </div>
        </ProfileSection>
      )}

      {/* Strengths */}
      {profile.strengths.length > 0 && (
        <ProfileSection title="Strengths">
          <ul className="flex flex-col gap-2" style={{ listStyle: 'none', padding: 0 }}>
            {profile.strengths.map((s) => (
              <li key={s} className="flex items-start gap-2" style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-body)', color: 'var(--manuscript)', lineHeight: 1.6 }}>
                <span style={{ color: 'var(--gentle-green)', marginTop: 2 }}>●</span>
                {s}
              </li>
            ))}
          </ul>
        </ProfileSection>
      )}

      {/* Cognitive patterns */}
      {profile.cognitivePatterns.length > 0 && (
        <ProfileSection title="Therapeutic Observations">
          <div className="flex flex-col gap-2.5">
            {profile.cognitivePatterns.map((p) => (
              <div
                key={p.pattern}
                style={{
                  fontFamily: 'var(--font-agent)',
                  fontSize: 'var(--text-ui)',
                  color: 'var(--bark-text)',
                  padding: '14px 18px',
                  background: 'rgba(139, 115, 85, 0.06)',
                  borderRadius: '0 var(--radius-surface) var(--radius-surface) 0',
                  lineHeight: 1.6,
                  fontWeight: 400,
                  borderLeft: '2px solid var(--amber)',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-ui)',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    fontSize: 'var(--text-meta)',
                    letterSpacing: '0.06em',
                    display: 'block',
                    marginBottom: 3,
                  }}
                >
                  {p.framework} Pattern
                </span>
                {p.description}
              </div>
            ))}
          </div>
        </ProfileSection>
      )}

      {/* Framework insights */}
      {profile.frameworkInsights.length > 0 && (
        <ProfileSection title="Framework Insights">
          <ul className="flex flex-col gap-2" style={{ listStyle: 'none', padding: 0 }}>
            {profile.frameworkInsights.map((f) => (
              <li key={f} className="flex items-start gap-2" style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-body)', color: 'var(--manuscript)', lineHeight: 1.6 }}>
                <span style={{ color: 'var(--dusk-blue)', marginTop: 2 }}>●</span>
                {f}
              </li>
            ))}
          </ul>
        </ProfileSection>
      )}

      {/* Growth Areas */}
      {profile.growthAreas.length > 0 && (
        <ProfileSection title="Growth Areas">
          <ul className="flex flex-col gap-2" style={{ listStyle: 'none', padding: 0 }}>
            {profile.growthAreas.map((g) => (
              <li key={g} className="flex items-start gap-2" style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-body)', color: 'var(--manuscript)', lineHeight: 1.6 }}>
                <span style={{ color: 'var(--amber)', marginTop: 2 }}>●</span>
                {g}
              </li>
            ))}
          </ul>
        </ProfileSection>
      )}
    </>
  )
}
