// Apply the saved light / dark mode before first paint (avoids a flash).
// Kept as a file (not inline) so the Content-Security-Policy can forbid inline scripts.
try {
  var t = JSON.parse(localStorage.getItem('pl:theme'))
  document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light' // default: white & purple
} catch {
  document.documentElement.dataset.theme = 'light'
}

// Installed Android app: show the launch screen (public/boot.css) until the app is ready.
try {
  if (/Android/i.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches)
    document.documentElement.classList.add('android-app')
} catch {
  /* ignore */
}
