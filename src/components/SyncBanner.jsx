import { AnimatePresence, motion } from 'framer-motion'
import { CloudOff, RefreshCw } from 'lucide-react'
import { useData } from '../context/DataContext'

/** Offline / waiting-to-sync status, shown at the top of every page. */
export default function SyncBanner() {
  const { online, pending, syncing } = useData()
  const show = !online || pending > 0
  const changes = `${pending} change${pending === 1 ? '' : 's'}`
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="sync"
          className={`sync-banner ${online ? 'is-syncing' : 'is-offline'}`}
          role="status"
          initial={{ opacity: 0, y: -10, height: 0, marginBottom: 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto', marginBottom: 14 }}
          exit={{ opacity: 0, y: -10, height: 0, marginBottom: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 34 }}
        >
          <div className="sync-banner-in">
            {online ? <RefreshCw size={16} className={syncing ? 'spin' : ''} /> : <CloudOff size={16} />}
            <span>
              {online ? (
                <>
                  <strong>Syncing</strong> · {changes} made offline
                </>
              ) : (
                <>
                  <strong>Offline</strong> · {pending ? `${changes} saved on this phone, will sync when you’re online` : 'changes are saved on this phone and sync later'}
                </>
              )}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
