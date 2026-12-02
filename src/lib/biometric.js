// Face ID / Touch ID sign-in = a passkey (WebAuthn) stored in the device's keychain.

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)
const isAppleTouch = () => /iPhone|iPad|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isMac = () => /Macintosh/.test(ua()) && !isAppleTouch()

/** What to call it on this device. */
export function biometricLabel() {
  if (isAppleTouch()) return 'Face ID'
  if (isMac()) return 'Touch ID'
  return 'passkey'
}

/** True when this device can do Face ID / Touch ID / Windows Hello etc. */
export async function biometricAvailable() {
  try {
    return !!window.PublicKeyCredential && (await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

/** Turn a passkey error into a short, human message ('' = user just cancelled). */
export function passkeyErrorMessage(error, label = biometricLabel()) {
  const code = error?.code || error?.error_code || ''
  const msg = String(error?.message || '')
  if (/NotAllowedError|cancel|aborted|not allowed|timed out/i.test(msg + ' ' + (error?.name || '')) || code === 'ERROR_CEREMONY_ABORTED') return ''
  if (code === 'passkey_disabled' || /passkey.*disabled/i.test(msg)) return `${label} sign-in isn't switched on yet (Supabase → Authentication → Passkeys).`
  if (code === 'webauthn_credential_not_found') return `${label} isn't set up for this account on this device yet. Sign in with your password, then turn on ${label} in Settings.`
  if (code === 'webauthn_credential_exists') return `${label} is already set up on this device.`
  if (code === 'too_many_passkeys') return 'Too many devices registered. Remove an old one in Settings first.'
  if (code === 'webauthn_challenge_expired') return 'That took too long. Please try again.'
  if (/does not support WebAuthn/i.test(msg)) return `This browser doesn't support ${label}.`
  if (/rp ?id|relying party|SecurityError|origin/i.test(msg)) return `${label} only works on hisaab-wise.netlify.app.`
  return `${label} didn't work. Please try again or use your password.`
}
