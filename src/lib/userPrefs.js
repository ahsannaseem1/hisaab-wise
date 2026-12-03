// Sync personal settings with the signed-in user's account (Supabase user_metadata.prefs).
// No database table needed: every user can read and update their own metadata.
// Guests: settings stay in this browser only and are wiped on exit – never sent anywhere.

import { clearUserPrefs, deviceValue, isUserPref, onUserPrefChange, setPrefUser, userPrefsSnapshot, writePref } from './storage'
import { supabase } from './supabase'

const PERSONAL = ['pl:theme', 'pl:palette', 'pl:payMethods', 'pl:hideAmounts', 'pl:displayName', 'pl:currency', 'pl:deductLoans', 'pl:sounds', 'pl:haptics', 'pl:sound:tap', 'pl:sound:toggle', 'pl:sound:income', 'pl:sound:expense', 'pl:sound:remove', 'pl:sound:success']
export const PREFS_EVENT = 'hw:prefs' // fired after a user's settings are loaded, so the UI re-reads them

let pushTimer = null
let guestMode = false
let unsub = null

function push() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(async () => {
    if (guestMode) return
    const prefs = userPrefsSnapshot()
    try {
      await supabase.auth.updateUser({ data: { prefs } })
    } catch {
      /* offline – the local copy is kept and the next change syncs everything */
    }
  }, 700)
}

/** Called when someone signs in (or a guest starts). Loads their settings and starts syncing. */
export async function startUserPrefs(user, { guest = false } = {}) {
  guestMode = guest
  setPrefUser(user.id)
  unsub?.()
  unsub = onUserPrefChange(() => push())

  if (guest) {
    window.dispatchEvent(new Event(PREFS_EVENT))
    return
  }
  // Fresh copy from the server (the cached session can hold older metadata from another device).
  let remote = user.user_metadata?.prefs
  try {
    const { data } = await supabase.auth.getUser()
    if (data?.user?.id === user.id) remote = data.user.user_metadata?.prefs
  } catch {
    /* offline: use what we have */
  }
  if (remote && Object.keys(remote).length) {
    for (const [k, v] of Object.entries(remote)) if (isUserPref(k)) writePref(k, v, { silent: true })
  } else {
    // First time on the new system: this device's current settings become the account's settings.
    let carried = false
    for (const k of PERSONAL) {
      const v = deviceValue(k)
      if (v !== undefined) {
        writePref(k, v, { silent: true })
        carried = true
      }
    }
    if (carried) push()
  }
  window.dispatchEvent(new Event(PREFS_EVENT))
}

/** Called on sign-out. Guests' settings are wiped from the device. */
export function stopUserPrefs(id, { guest = false } = {}) {
  clearTimeout(pushTimer)
  unsub?.()
  unsub = null
  if (guest && id) clearUserPrefs(id)
  setPrefUser(null)
  guestMode = false
  window.dispatchEvent(new Event(PREFS_EVENT))
}
