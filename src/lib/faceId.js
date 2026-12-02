import { toast } from 'sonner'
import { biometricLabel, passkeyErrorMessage } from './biometric'
import { writePref } from './storage'
import { supabase } from './supabase'

/** Register this device's Face ID / Touch ID as a passkey for the signed-in user. */
export async function registerFaceId() {
  const label = biometricLabel()
  const { error } = await supabase.auth.registerPasskey()
  if (error) {
    const msg = passkeyErrorMessage(error, label)
    if (msg) toast.error(`Couldn't set up ${label}`, { description: msg })
    return false
  }
  writePref('pl:hasPasskey', true)
  toast.success(`${label} is on`, { description: `Next time, tap "Sign in with ${label}".` })
  return true
}
