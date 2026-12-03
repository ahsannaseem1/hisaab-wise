import { useAuth } from '../context/AuthContext'
import { prettyName } from './auth'

/** "abdullah.khaleeq@hisaabwise.invalid" → "Abdullah Khaleeq" */
const useUserName = () => {
  const { user } = useAuth()
  return prettyName(user?.email || '')
}

export default useUserName
