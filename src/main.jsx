import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { installHaptics } from './lib/haptics'
import { installSounds } from './lib/sound'

installHaptics()
installSounds()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Android launch screen (index.html #boot): fade out once the app has drawn its first screen.
const boot = document.getElementById('boot')
if (boot) {
  const started = performance.now()
  requestAnimationFrame(() =>
    setTimeout(() => {
      boot.classList.add('out')
      setTimeout(() => boot.remove(), 400)
    }, Math.max(0, 650 - (performance.now() - started))),
  )
}
