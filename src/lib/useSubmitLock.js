import { useMemo, useRef } from 'react'

/**
 * One tap = one save.
 * A second tap that lands before React re-renders (so the button isn't disabled yet) is ignored.
 * Forms keep it locked after a successful save, so a screen or sheet that is closing can't be
 * submitted again; they call release() only when the save failed (so the user can retry).
 *
 *   const lock = useSubmitLock()
 *   if (!lock.take()) return
 *   try { await save(...) } catch (e) { lock.release(); ... }
 */
export function useSubmitLock() {
  const locked = useRef(false)
  return useMemo(
    () => ({
      take: () => (locked.current ? false : (locked.current = true)),
      release: () => {
        locked.current = false
      },
    }),
    [],
  )
}
