// all themes (colors in css/theme.css; index.html keeps the same list to set the theme before paint)
export const THEMES = ['light', 'dark', 'linen', 'matte', 'sage', 'hygge', 'spruce', 'fjord'] as const

export type Theme = (typeof THEMES)[number]

// dark themes go in the right column of the settings picker, the rest on the left
const DARK: readonly Theme[] = ['dark', 'hygge', 'spruce', 'fjord']
export const isDarkTheme = (theme: Theme) => DARK.includes(theme)

export const isTheme = (value: unknown): value is Theme =>
  THEMES.includes(value as Theme)
