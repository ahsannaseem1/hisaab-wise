import { useEffect } from 'react'
import { toast } from 'sonner'
import { biometricAvailable, biometricLabel } from '../lib/biometric'
import { readPref } from '../lib/storage'
import { registerFaceId } from '../lib/faceId'

/** Right after a password sign-in on a Face ID device: offer to turn it on (once). */
export default function PasskeyOffer() {
  useEffect(() => {
    let flagged = false
    try {
      flagged = sessionStorage.getItem('pl:offerPasskey') === '1'
      sessionStorage.removeItem('pl:offerPasskey')
    } catch {
      /* ignore */
    }
    if (!flagged || readPref('pl:hasPasskey', false)) return
    biometricAvailable().then((ok) => {
      if (!ok) return
      const label = biometricLabel()
      toast(`Sign in with ${label} next time?`, {
        description: 'No password needed – just look at your phone.',
        action: { label: `Turn on`, onClick: () => registerFaceId() },
        duration: 12000,
      })
    })
  }, [])
  return null
}
