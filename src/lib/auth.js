// Sign in with a short username instead of an email.
// Supabase only accepts emails, so "ahsan" becomes "ahsan@hisaabwise.invalid" behind the scenes.
// ".invalid" is a reserved domain (RFC 2606): nobody can ever register it, so no one can
// receive password-reset emails for these accounts.
export const LOGIN_DOMAIN = 'hisaabwise.invalid'

export function usernameToEmail(username) {
  const u = username.trim().toLowerCase()
  return u.includes('@') ? u : `${u}@${LOGIN_DOMAIN}`
}

export function displayName(email = '') {
  if (email === 'guest@hisaabwise.invalid') return 'guest'
  return email.endsWith(`@${LOGIN_DOMAIN}`) ? email.slice(0, -LOGIN_DOMAIN.length - 1) : email
}
