// Turn Supabase / Postgres / network errors into short, human messages.
// Raw database errors are never shown to the user (they leak schema details and confuse).

export const MAX_AMOUNT = 999_999_999_999.99 // numeric(14, 2)

export function friendlyError(err) {
  const msg = String(err?.message || err || '')
  const code = err?.code
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(msg)) return 'You appear to be offline. Check your connection and try again.'
  if (code === '23505' || /duplicate|unique/i.test(msg)) return 'That already exists.'
  if (code === '22003' || /numeric field overflow|out of range/i.test(msg)) return 'That amount is too large.'
  if (code === '23514' || /check constraint/i.test(msg)) return 'Some of the details aren’t valid. Please check and try again.'
  if (code === '23503' || /foreign key/i.test(msg)) return 'That category no longer exists. Refresh and try again.'
  if (code === 'PGRST301' || /jwt|expired|not authenticated/i.test(msg) || err?.status === 401) return 'Your session has expired. Please sign in again.'
  if (code === '42501' || /permission denied|row-level security/i.test(msg)) return 'You don’t have permission to do that.'
  if (/rate limit|too many requests/i.test(msg) || err?.status === 429) return 'Too many attempts. Please wait a minute and try again.'
  return 'Something went wrong. Please try again.'
}

/** Rethrow a Supabase error with a friendly message, keeping the original for debugging. */
export function raise(error) {
  const e = new Error(friendlyError(error))
  e.code = error?.code
  e.cause = error
  throw e
}
