import { scale, verticalScale } from '../../utils/scaling'

export const spacing = Object.freeze({
  xxs: scale(2),
  xs: scale(4),
  sm: scale(8),
  md: scale(12),
  lg: scale(16),
  xl: scale(20),
  xxl: scale(24),
  section: verticalScale(28)
})

// Vertical rhythm for multivendor Discovery. Every section applies these itself,
// so two adjacent sections sit sectionTop + sectionBottom (16pt) apart.
export const discoverySpacing = Object.freeze({
  bannerTop: scale(16),
  bannerBottom: scale(4),
  sectionTop: scale(12),
  sectionBottom: scale(4)
})

export const radii = Object.freeze({
  none: 0,
  sm: scale(8),
  md: scale(16),
  tile: scale(12),
  lg: scale(24),
  xl: scale(32),
  round: scale(999)
})

export const sizes = Object.freeze({
  touchTarget: scale(44),
  headerContent: verticalScale(56),
  iconButton: scale(36),
  input: verticalScale(48),
  primaryButton: verticalScale(48),
  compactTile: scale(80)
})

export const typeScale = Object.freeze({
  display: { fontSize: scale(28), lineHeight: scale(34), fontWeight: '700' },
  title: { fontSize: scale(22), lineHeight: scale(28), fontWeight: '700' },
  heading: { fontSize: scale(18), lineHeight: scale(24), fontWeight: '700' },
  body: { fontSize: scale(14), lineHeight: scale(20), fontWeight: '400' },
  bodyStrong: { fontSize: scale(14), lineHeight: scale(20), fontWeight: '600' },
  caption: { fontSize: scale(12), lineHeight: scale(16), fontWeight: '400' }
})

// Dastras tokens (design/tokens.json).
const lightColors = Object.freeze({
  canvas: '#F5F7FC',
  surface: '#FFFFFF',
  surfaceSubtle: '#EAEEF7',
  surfaceElevated: '#FFFFFF',
  textPrimary: '#0E1633',
  textSecondary: '#56607E',
  textMuted: '#56607E',
  textOnAccent: '#0E1633',
  textOnDanger: '#FFFFFF',
  borderSubtle: '#DDE3F0',
  borderStandard: '#DDE3F0',
  overlay: 'rgba(12, 26, 79, 0.46)',
  skeleton: '#EAEEF7',
  skeletonHighlight: '#F5F7FC',
  success: '#1C3FB7',
  warning: '#B98A00',
  danger: '#C62A1F',
  info: '#1C3FB7'
})

const darkColors = Object.freeze({
  canvas: '#0A0F1F',
  surface: '#131A30',
  surfaceSubtle: '#060914',
  surfaceElevated: '#131A30',
  textPrimary: '#EEF2FB',
  textSecondary: '#9BA5C4',
  textMuted: '#9BA5C4',
  textOnAccent: '#0E1633',
  textOnDanger: '#0A0F1F',
  borderSubtle: '#222B47',
  borderStandard: '#222B47',
  overlay: 'rgba(0, 0, 0, 0.72)',
  skeleton: '#060914',
  skeletonHighlight: '#131A30',
  success: '#8FA9FF',
  warning: '#FFC400',
  danger: '#FF7A70',
  info: '#8FA9FF'
})

export const resolveMultivendorTokens = (themeName, legacyTheme = {}) => {
  const isDark = themeName === 'Dark'
  const colors = isDark ? darkColors : lightColors

  return {
    isDark,
    colors: {
      ...colors,
      accent: '#FFC400',
      accentForeground: isDark ? '#8FA9FF' : '#1C3FB7',
      accentSubtle: isDark ? '#17234D' : '#E6ECFC',
      focus: isDark ? '#8FA9FF' : '#1C3FB7'
    },
    spacing,
    radii,
    sizes,
    typeScale
  }
}
