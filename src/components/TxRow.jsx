import { CloudOff, Landmark, TrendingUp } from 'lucide-react'
import { memo } from 'react'
import { useNavigate } from 'react-router-dom'
import { whenLabel } from '../lib/insights'
import Money from '../ui/Money'
import { IconTile } from '../ui/kit'
import Tick from './Tick'

/** One transaction: icon tile · title · when · method · signed amount. Opens Details. */
function TxRow({ row, cat, sub, showTime = true }) {
  const navigate = useNavigate()
  const income = row._type === 'incomes'
  const loan = row._type === 'loans'
  const meta = sub ?? [row.note, row.payment_method, whenLabel(row, { time: showTime })].filter(Boolean).join(' · ')
  return (
    <li>
      <button type="button" className="tx-row" onClick={() => navigate(`/t/${row._type}/${row.id}`)}>
        {income ? <IconTile Icon={TrendingUp} tone="pos" /> : loan ? <IconTile Icon={Landmark} /> : <IconTile icon={cat?.icon} />}
        <span className="tx-main">
          <span className="tx-title">{row.title}</span>
          <span className="tx-sub">
            {meta}
            {row._pending && (
              <span className="pending-tag">
                <CloudOff size={11} /> Not synced
              </span>
            )}
          </span>
        </span>
        <Money value={row.amount} sign={income ? '+' : '-'} className={`tx-amount ${income ? 'pos' : ''}`} />
        <Tick />
      </button>
    </li>
  )
}

export default memo(TxRow, (a, b) => a.row === b.row && a.cat === b.cat && a.sub === b.sub && a.showTime === b.showTime)
