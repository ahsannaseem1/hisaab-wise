import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { prettyName } from './auth'
import { readPref } from './storage'

/** Display name: the one chosen in Profile → Personal information, else from the username
 *  ("abdullah.khaleeq" → "Abdullah Khaleeq"). Guests are "Guest". */
const useUserName = () => {
  const { user, isGuest } = useAuth()
  const [custom, setCustom] = useState(() => readPref('pl:displayName', ''))
  useEffect(() => {
    const on = () => setCustom(readPref('pl:displayName', ''))
    window.addEventListener('hw:prefs', on)
    window.addEventListener('hw:name', on)
    return () => {
      window.removeEventListener('hw:prefs', on)
      window.removeEventListener('hw:name', on)
    }
  }, [])
  if (isGuest) return 'Guest'
  return (typeof custom === 'string' && custom.trim()) || prettyName(user?.email || '')
}

export default useUserName
