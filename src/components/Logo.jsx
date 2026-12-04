// The Hisaab Wise mark: a white wallet (outline, flap, clasp) on a purple rounded tile.
// Same drawing as public/favicon.svg and the phone app icons.
export const MARK_PURPLE = '#743EE4'
export const WALLET_PATHS = ['M150.5 221.8H303.4', 'M362.4 256.6H304a23.75 23.75 0 0 0 0 47.5h58.4']

export function LogoMark({ size = 36, className = '' }) {
  return (
    <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <rect width="512" height="512" rx="160" fill={MARK_PURPLE} />
      <g fill="none" stroke="#fff" strokeWidth="23" strokeLinecap="round" strokeLinejoin="round">
        <rect x="150.5" y="173.2" width="211.9" height="178.3" rx="31" />
        {WALLET_PATHS.map((d) => (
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
