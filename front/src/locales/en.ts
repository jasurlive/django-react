// English: the source of truth. Every other locale must have exactly these keys
// (TypeScript checks it via the Messages type). Use {name} for values passed to t().
const en = {
  'menu.home': 'Home',
  'menu.users': 'Users',
  'menu.analytics': 'Analytics',
  'menu.reports': 'Reports',
  'menu.database': 'Database',
  'menu.security': 'Security',
  'menu.settings': 'Settings',
  'menu.toggle': 'Toggle sidebar (`)',

  'settings.title': 'Settings',
  'settings.theme': 'Theme',
  'settings.light': 'Light',
  'settings.dark': 'Dark',
  'settings.language': 'Language',
  'settings.display': 'Display',
  'settings.fullscreen': 'Fullscreen',
  'settings.fullscreenHint': 'Hide browser bars',
  'settings.fullscreenUnsupported': 'Not supported in this browser.',
  'settings.shortcuts': 'Shortcuts',
  'settings.shortcutsHint': 'On Mac, use ⌘ instead of Ctrl.',
  'settings.shortcut.sidebar': 'Toggle sidebar',
  'settings.shortcut.theme': 'Next theme',
  'settings.shortcut.fullscreen': 'Leave fullscreen',
  'settings.tips': 'Tips',
  'settings.tip.theme': 'Theme and language are saved in this browser.',
  'settings.tip.mobile': 'On phones, swipe the rotating menu icon up or down for more pages.',
  'settings.tip.errors': 'Page broken? Reload it.',
  'settings.feedback': 'Feedback',

  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.linen': 'Linen',
  'theme.matte': 'Matte',
  'theme.sage': 'Sage',
  'theme.hygge': 'Hygge',
  'theme.spruce': 'Spruce',
  'theme.fjord': 'Fjord',

  'notFound.title': 'Page not found',
  'notFound.text': "The page you're looking for doesn't exist.",
  'notFound.back': 'Back home',

  'error.title': 'Something went wrong',
  'error.text': 'Try reloading the page.',
  'error.reload': 'Reload',
}

export type MessageKey = keyof typeof en
export type Messages = Record<MessageKey, string>

export default en satisfies Messages
