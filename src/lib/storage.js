// Preferences storage.
// • Device settings (install hint, "Face ID set up here") live in localStorage as-is.
// • Personal settings (theme, currency, deduct-loans, haptics on/off, sounds + Sound lab choices) belong to the
//   signed-in USER: stored under that user's key on this device (instant start, works offline)
//   and synced to their account by lib/userPrefs.js, so they follow them to any device.
// localStorage can throw (private mode, blocked storage) – never let it crash the app.

const USER_KEYS = new Set(['pl:theme', 'pl:palette', 'pl:currency', 'pl:deductLoans', 'pl:sounds', 'pl:haptics', 'pl:payMethods', 'pl:notifRead', 'pl:notifSettings', 'pl:hideAmounts', 'pl:displayName', 'pl:aiPrefs', 'pl:catLayout'])
export const isUserPref = (key) => USER_KEYS.has(key) || key.startsWith('pl:sound:') || key.startsWith('pl:lastPay:')

let userId = null // set by userPrefs when someone signs in (null on the login screen)
const listeners = new Set()

export const setPrefUser = (id) => {
  userId = id
}
export const prefUser = () => userId
/** Called with (key, value) whenever a personal setting changes (used to sync to the account). */
export const onUserPrefChange = (fn) => (listeners.add(fn), () => listeners.delete(fn))

const scoped = (key) => (userId && isUserPref(key) ? `pl:u:${userId}:${key.slice(3)}` : key)

export function readPref(key, fallback) {
  try {
    const raw = localStorage.getItem(scoped(key))
    return raw === null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writePref(key, value, { silent = false } = {}) {
  try {
    localStorage.setItem(scoped(key), JSON.stringify(value))
    // The last theme/palette used also stays as the device default, so the login screen and the very first
    // paint (public/theme-init.js) match whoever used the app last.
    if ((key === 'pl:theme' || key === 'pl:palette') && userId) localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
  if (!silent && userId && isUserPref(key)) listeners.forEach((fn) => fn(key, value))
}

/** All personal settings for the current user, as { key: value }. */
export function userPrefsSnapshot() {
  const out = {}
  if (!userId) return out
  try {
    const prefix = `pl:u:${userId}:`
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(prefix)) out[`pl:${k.slice(prefix.length)}`] = JSON.parse(localStorage.getItem(k))
    }
  } catch {
    /* ignore */
  }
  return out
}

/** Remove a user's personal settings from this device (used for guests on exit). */
export function clearUserPrefs(id) {
  try {
    const prefix = `pl:u:${id}:`
    const keys = []
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(prefix)) keys.push(localStorage.key(i))
    keys.forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}

/** Device-level (unscoped) value of a personal setting – used to carry existing choices over. */
export function deviceValue(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}
