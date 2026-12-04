// Sync personal settings with the signed-in user's account (Supabase user_metadata.prefs).
// No database table needed: every user can read and update their own metadata.
// Guests: settings stay in this browser only and are wiped on exit – never sent anywhere.

import { clearUserPrefs, deviceValue, isUserPref, onUserPrefChange, setPrefUser, userPrefsSnapshot, writePref } from './storage'
import { supabase } from './supabase'

const PERSONAL = ['pl:theme', 'pl:palette', 'pl:payMethods', 'pl:hideAmounts', 'pl:displayName', 'pl:currency', 'pl:deductLoans', 'pl:sounds', 'pl:haptics', 'pl:sound:tap', 'pl:sound:toggle', 'pl:sound:income', 'pl:sound:expense', 'pl:sound:remove', 'pl:sound:success', 'pl:catLayout']
export const PREFS_EVENT = 'hw:prefs' // fired after a user's settings are loaded, so the UI re-reads them

let pushTimer = null
// "changed on this phone but not yet saved to the account" – survives closing the app, so the next
// start sends the local settings instead of overwriting them with the older copy from the account.
const DIRTY = (id) => `hw:prefsDirty:${id}`
const mark = (id, on) => {
  try {
    if (on) localStorage.setItem(DIRTY(id), '1')
    else localStorage.removeItem(DIRTY(id))
  } catch {
    /* ignore */
  }
}
const isDirty = (id) => {
  try {
    return localStorage.getItem(DIRTY(id)) === '1'
  } catch {
    return false
  }
}
let currentId = null
let guestMode = false
let unsub = null

function push() {
  clearTimeout(pushTimer)
  if (guestMode) return
  const id = currentId
  if (id) mark(id, true)
  pushTimer = setTimeout(async () => {
    const prefs = userPrefsSnapshot()
    try {
      const { error } = await supabase.auth.updateUser({ data: { prefs } })
      if (!error && id === currentId) mark(id, false)
    } catch {
      /* offline – stays marked, sent on the next change or the next start */
    }
  }, 700)
}

/** Called when someone signs in (or a guest starts). Loads their settings and starts syncing. */
export async function startUserPrefs(user, { guest = false } = {}) {
  guestMode = guest
  currentId = user.id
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
  if (isDirty(user.id)) {
    // changes made here never reached the account (app closed quickly / offline): this phone wins
    push()
  } else if (remote && Object.keys(remote).length) {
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
  currentId = null
  guestMode = false
  window.dispatchEvent(new Event(PREFS_EVENT))
}
