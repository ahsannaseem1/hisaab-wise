// Apply the saved / system theme before first paint (avoids a light→dark flash).
// Kept as a file (not inline) so the Content-Security-Policy can forbid inline scripts.
try {
  var t = JSON.parse(localStorage.getItem('pl:theme'))
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = t
  var pal = JSON.parse(localStorage.getItem('pl:palette'))
  document.documentElement.dataset.palette = /^(sky|violet|graphite|navy|evergreen|sand)$/.test(pal) ? pal : 'sky'
} catch {
  /* storage blocked – fall back to CSS default */
}

// Installed Android app: show the iPhone-style launch screen (public/boot.css) until the app is ready.
try {
  if (/Android/i.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches)
    document.documentElement.classList.add('android-app')
} catch {
  /* ignore */
}
