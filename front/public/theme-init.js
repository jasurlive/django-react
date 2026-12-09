// set the theme before first paint so dark mode doesn't flash light (a file, not inline, so the CSP can forbid inline scripts)
// same list as src/lib/themes.ts; first visit: fjord
try {
  var themes = ['light', 'dark', 'linen', 'matte', 'sage', 'hygge', 'spruce', 'fjord']
  var saved = localStorage.getItem('theme')
  document.documentElement.dataset.theme = themes.indexOf(saved) !== -1 ? saved : 'fjord'
} catch {
  document.documentElement.dataset.theme = 'fjord'
}
