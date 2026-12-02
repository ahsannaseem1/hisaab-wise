import { Link } from 'react-router-dom'
import useUserName from '../lib/useUserName'

const partOfDay = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}


/** Round initial avatar → Settings. */
export function Avatar({ size = 36 }) {
  const name = useUserName()
  return (
    <Link to="/settings" className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-label={`Account: ${name}`}>
      {name.charAt(0) || '?'}
    </Link>
  )
}

/** "Good evening, Ahsan" header for the Overview page. */
export default function Greeting() {
  const name = useUserName()
  return (
    <div className="greeting">
      <div>
        <p className="greeting-sub">{partOfDay()},</p>
        <h1 className="greeting-name">{name}</h1>
      </div>
      <Avatar size={44} />
    </div>
  )
}
