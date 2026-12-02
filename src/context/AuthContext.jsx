import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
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
  const signOut = () => supabase.auth.signOut({ scope: 'local' })

  return (
    <AuthCtx.Provider value={{ session, user: session?.user ?? null, ready, signIn, signInWithPasskey, signOut }}>
      {children}
    </AuthCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthCtx)
