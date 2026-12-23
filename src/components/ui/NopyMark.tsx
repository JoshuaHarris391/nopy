import { useSettingsStore } from '../../stores/settingsStore'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import nopyLogo from '../../assets/nopy_logo_v2_detail.png'
import nopyLogoDark from '../../assets/nopy_logo_v2_detail_white.png'

/** The nopy mark, in the version that suits the theme. */
export function NopyMark({ size, style }: { size: number; style?: React.CSSProperties }) {
  const theme = useSettingsStore((s) => s.theme)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const isDark = theme === 'dark' || (theme === 'system' && systemDark)
  return <img src={isDark ? nopyLogoDark : nopyLogo} alt="nopy" style={{ width: size, height: size, objectFit: 'contain', ...style }} />
}
