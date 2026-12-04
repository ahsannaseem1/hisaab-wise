import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/legacy.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/screens.css'
import './styles/pages.css'
import './styles/glass.css'
import './styles/responsive.css'
import './styles/brand.css'
import { installHaptics } from './lib/haptics'
import { installSounds } from './lib/sound'
import { installPressLight } from './lib/press'

installHaptics()
installSounds()
installPressLight()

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
