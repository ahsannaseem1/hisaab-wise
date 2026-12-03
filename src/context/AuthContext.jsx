import { createContext, useContext, useEffect, useState } from 'react'
import { GUEST_EMAIL, endGuest, isGuest, startGuest } from '../lib/guest'
import { supabase } from '../lib/supabase'
import { clearCache } from '../lib/offline'
import { startUserPrefs, stopUserPrefs } from '../lib/userPrefs'

// Opened with no internet and the sign-in token needs renewing? Supabase can't renew it offline and
// reports "no session" – but the saved sign-in is still on this phone. Keep using it (the app works
// from its saved copy) until the connection is back and Supabase renews it for real.
function savedSession() {
  try {
    const s = JSON.parse(localStorage.getItem(supabase.auth.storageKey) || 'null')
    return s?.user?.id && s.refresh_token ? s : null
  } catch {
    return null
  }
}

// Guest "session": lives only in this tab, has no Supabase token, so the database is unreachable.
const GUEST_SESSION = { guest: true, user: { id: 'guest', email: GUEST_EMAIL } }

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [guest, setGuest] = useState(isGuest)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // If Supabase can't be reached, still leave the splash screen (shows login instead of hanging).
    // Offline, Supabase keeps retrying the token renewal for up to ~30 s before answering – don't make
    // people wait: with no connection (or no answer in 3 s) open with the saved sign-in.
    let answered = false
    const useSaved = () => {
      if (answered) return
      const s = savedSession()
      if (!s) return
      answered = true
      setSession(s)
      setReady(true)
    }
    const timer = setTimeout(useSaved, navigator.onLine === false ? 0 : 3000)
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session ?? savedSession()))
      .catch(() => setSession(savedSession()))
      .finally(() => {
        answered = true
        clearTimeout(timer)
        setReady(true)
      })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => setSession(s ?? (event === 'SIGNED_OUT' ? null : savedSession())))
    // Back online: let Supabase renew the token now (fires TOKEN_REFRESHED with the real session).
    const renew = () => supabase.auth.getSession().then(({ data }) => data.session && setSession(data.session)).catch(() => {})
    window.addEventListener('online', renew)
    return () => {
      clearTimeout(timer)
      sub.subscription.unsubscribe()
      window.removeEventListener('online', renew)
    }
  }, [])

  const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password })
  const signInWithPasskey = (opts) => supabase.auth.signInWithPasskey(opts)
  // Only sign out this device – your phone stays signed in when you sign out on the laptop.
  const signOut = () => {
    if (guest) {
      endGuest() // wipes all guest data from this tab
      setGuest(false)
      return Promise.resolve()
    }
    if (session?.user?.id) clearCache(session.user.id) // the saved copy of their data (unsynced changes stay)
    return supabase.auth.signOut({ scope: 'local' }).finally(() => setSession(null))
  }
  const enterGuest = () => {
    startGuest()
    setGuest(true)
  }
  const current = guest ? GUEST_SESSION : session

  // Personal settings follow the signed-in person (guests: this tab only).
  const personId = current?.user?.id
  useEffect(() => {
    if (!personId) return
    startUserPrefs(current.user, { guest })
    return () => stopUserPrefs(personId, { guest })
    // only when the person changes – not on token refreshes or metadata updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId, guest])

  return (
    <AuthCtx.Provider value={{ session: current, user: current?.user ?? null, isGuest: guest, ready, signIn, signInWithPasskey, signOut, enterGuest }}>
      {children}
    </AuthCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthCtx)
