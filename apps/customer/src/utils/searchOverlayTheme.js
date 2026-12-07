// SearchOverlay is not on the kit yet: feed it kit colours under its old token names.
export const searchOverlayTheme = (c, isRTL) => ({
  isRTL,
  borderColor: c.line,
  fontMainColor: c.ink,
  fontSecondColor: c.inkMuted,
  primary: c.blue,
  white: c.onBlue,
  themeBackground: c.surface,
  grey100: c.surfaceSunken
})
