import { Check, ChevronDown, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import Tick from './Tick'

// The symbol is what the app stores and shows (e.g. "Rs 1,000"). Flags are emoji, so nothing to download.
export const CURRENCIES = [
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', flag: '🇵🇰' },
  { code: 'USD', symbol: '$', name: 'US Dollar', flag: '🇺🇸' },
  { code: 'EUR', symbol: '€', name: 'Euro', flag: '🇪🇺' },
  { code: 'GBP', symbol: '£', name: 'British Pound', flag: '🇬🇧' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', flag: '🇦🇪' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', flag: '🇸🇦' },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', flag: '🇶🇦' },
  { code: 'KWD', symbol: 'KWD', name: 'Kuwaiti Dinar', flag: '🇰🇼' },
  { code: 'OMR', symbol: 'OMR', name: 'Omani Rial', flag: '🇴🇲' },
  { code: 'BHD', symbol: 'BHD', name: 'Bahraini Dinar', flag: '🇧🇭' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', flag: '🇮🇳' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', flag: '🇧🇩' },
  { code: 'AFN', symbol: 'Af', name: 'Afghan Afghani', flag: '🇦🇫' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', flag: '🇹🇷' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', flag: '🇲🇾' },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', flag: '🇨🇳' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', flag: '🇯🇵' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', flag: '🇨🇦' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', flag: '🇦🇺' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', flag: '🇳🇿' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', flag: '🇨🇭' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', flag: '🇸🇬' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', flag: '🇿🇦' },
]
const findBySymbol = (s) => CURRENCIES.find((c) => c.symbol === s) || (s === 'PKR' ? CURRENCIES[0] : null)

function CurrencyRow({ c, on, onPick }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={`cur-row ${on ? 'on' : ''}`} onClick={() => onPick(c)}>
      <span className="cur-flag" aria-hidden="true">
        {c.flag}
      </span>
      <span className="grow">
        <strong>{c.name}</strong>
        <small>{c.code}</small>
      </span>
      <span className="cur-symbol">{c.symbol}</span>
      {on ? <Check size={18} className="cur-check" /> : <span className="cur-check-space" />}
      <Tick />
    </button>
  )
}

/** "Dropdown" for the currency: shows the current one; tap to pick from the list (searchable). */
export default function CurrencyPicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const current = findBySymbol(value) || { code: '—', symbol: value, name: 'Custom symbol', flag: '💱' }
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? CURRENCIES.filter((c) => `${c.name} ${c.code} ${c.symbol}`.toLowerCase().includes(t)) : CURRENCIES
  }, [q])
  const pick = (c) => {
    onChange(c.symbol)
    setOpen(false)
    setQ('')
  }
  return (
    <>
      <button type="button" className="cur-select" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Currency: ${current.name}`}>
        <span className="cur-flag" aria-hidden="true">
          {current.flag}
        </span>
        <span className="grow">
          <strong>{current.name}</strong>
          <small>
            {current.code} · shows as {current.symbol} 1,000
          </small>
        </span>
        <ChevronDown size={19} className="muted" />
        <Tick />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose currency">
        <div className="cur-sheet">
          <div className="search-box">
            <Search size={18} />
            <input placeholder="Search currency or country" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search currencies" />
          </div>
          <div className="cur-list" role="radiogroup" aria-label="Currency">
            {list.map((c) => (
              <CurrencyRow key={c.code} c={c} on={c.symbol === current.symbol} onPick={pick} />
            ))}
            {!list.length && <p className="hint">No currency matches “{q}”.</p>}
          </div>
        </div>
      </Sheet>
    </>
  )
}
