import { useId } from 'react'

// The wallet icon – same drawing as public/favicon.svg and the phone app icons.
const WALLET = ['M354 182v-38a24 24 0 0 0-24-24H158a40 40 0 0 0 0 80h196a24 24 0 0 1 24 24v48h-60a40 40 0 0 0 0 80h60v48a24 24 0 0 1-24 24H158a40 40 0 0 1-40-40V160', 'M378 352v-80']

export function LogoMark({ size = 36, className = '' }) {
  const id = useId() // unique gradient id – several logos can be on screen at once
  return (
    <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-1, #6d5dfc)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-2, #c04bd8)" }} />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${id})`} />
      <g fill="none" stroke="#fff" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round">
        {WALLET.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  )
}

/** Full logo. `mark={false}` shows only the name. `urdu` adds the حساب وائز line under the English name (used on the login screen). */
export default function Logo({ size = 36, urdu = false, mark = true, className = '' }) {
  return (
    <span className={`logo ${urdu ? 'logo-stacked' : ''} ${className}`} role="img" aria-label="Hisaab Wise">
      {mark && <LogoMark size={size} />}
      <span className="logo-text" aria-hidden="true">
        <span className="logo-name">
          Hisaab <span className="logo-wise">Wise</span>
        </span>
        {urdu && (
          <span className="logo-urdu" lang="ur" dir="rtl">
            حساب وائز
          </span>
        )}
      </span>
    </span>
  )
}
