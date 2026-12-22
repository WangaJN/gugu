import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../lib/supabase.ts'

type AsyncState<T> = { data: T | undefined; error: string | null; loading: boolean }

// Load data when a page opens (and whenever `deps` change), tracking the
// three states every screen must handle: loading, error, and data.
//
// `cancelled` guards against a classic bug: if the page changes before an
// old request finishes, we must not show that stale answer.
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: null, loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState((previous) => ({ ...previous, loading: true, error: null }))
    load().then(
      (data) => !cancelled && setState({ data, error: null, loading: false }),
      (error) => !cancelled && setState({ data: undefined, error: errorMessage(error), loading: false }),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}
