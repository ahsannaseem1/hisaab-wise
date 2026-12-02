import { useAuth } from '../context/AuthContext'
import { displayName } from './auth'

/** "ahsan@hisaabwise.invalid" → "Ahsan" */
const useUserName = () => {
  const { user } = useAuth()
  const n = displayName(user?.email || '')
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''
}

export default useUserName
