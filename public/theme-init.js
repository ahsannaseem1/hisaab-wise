// Apply the saved / system theme before first paint (avoids a light→dark flash).
// Kept as a file (not inline) so the Content-Security-Policy can forbid inline scripts.
try {
  var t = JSON.parse(localStorage.getItem('pl:theme'))
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = t
} catch {
  /* storage blocked – fall back to CSS default */
}
