import { useCallback, useEffect, useState } from 'react'
import { getSession, onAuthStateChange } from '../lib/api'

// session: undefined = still loading, null = signed out, { user } = signed in
export function useSession() {
  const [session, setSession] = useState(undefined)
  const [pinLength, setPinLength] = useState(4)
  const [serverError, setServerError] = useState(null)

  const reloadSession = useCallback(async () => {
    setSession(undefined)
    setServerError(null)
    const result = await getSession()
    if (result.error) {
      setServerError({ message: result.error, code: result.code })
      setSession(null)
      return
    }
    setPinLength(result.pinLength ?? 4)
    setServerError(null)
    setSession(result.session)
  }, [])

  useEffect(() => {
    let cancelled = false

    getSession().then((result) => {
      if (cancelled) return
      if (result.error) {
        setServerError({ message: result.error, code: result.code })
        setSession(null)
      } else {
        setPinLength(result.pinLength ?? 4)
        setServerError(null)
        setSession(result.session)
      }
    })

    const unsubscribe = onAuthStateChange((next) => {
      if (cancelled) return
      setServerError(null)
      setSession(next)
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return { session, pinLength, setPinLength, serverError, reloadSession }
}
