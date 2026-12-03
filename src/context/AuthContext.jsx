import { createContext, useContext, useEffect, useState } from 'react'
import { GUEST_EMAIL, endGuest, isGuest, startGuest } from '../lib/guest'
import { supabase } from '../lib/supabase'

// Guest "session": lives only in this tab, has no Supabase token, so the database is unreachable.
const GUEST_SESSION = { guest: true, user: { id: 'guest', email: GUEST_EMAIL } }

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [guest, setGuest] = useState(isGuest)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // If Supabase can't be reached, still leave the splash screen (shows login instead of hanging).
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setReady(true))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password })
  const signInWithPasskey = () => supabase.auth.signInWithPasskey()
  // Only sign out this device – your phone stays signed in when you sign out on the laptop.
  const signOut = () => {
    if (guest) {
      endGuest() // wipes all guest data from this tab
      setGuest(false)
      return Promise.resolve()
    }
    return supabase.auth.signOut({ scope: 'local' })
  }
  const enterGuest = () => {
    startGuest()
    setGuest(true)
  }
  const current = guest ? GUEST_SESSION : session

  return (
    <AuthCtx.Provider value={{ session: current, user: current?.user ?? null, isGuest: guest, ready, signIn, signInWithPasskey, signOut, enterGuest }}>
      {children}
    </AuthCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthCtx)
