import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchMenu } from '../lib/api'

const MENU_POLL_MS = 6000

export function useMenu() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [realtimeStatus, setRealtimeStatus] = useState('connecting')
  const [hasLoaded, setHasLoaded] = useState(false)

  const requestSeqRef = useRef(0)
  const hasLoadedRef = useRef(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    const seq = ++requestSeqRef.current
    if (silent && hasLoadedRef.current) {
      setRefreshing(true)
    } else if (!hasLoadedRef.current) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }

    try {
      const { data, error: queryError } = await fetchMenu()

      if (seq !== requestSeqRef.current) return

      if (queryError) {
        setError(queryError)
        setRealtimeStatus('reconnecting')
      } else {
        setError(null)
        setProducts(data ?? [])
        setLastUpdated(new Date())
        setRealtimeStatus('live')
        hasLoadedRef.current = true
        setHasLoaded(true)
      }
    } catch {
      if (seq !== requestSeqRef.current) return
      setError('Network error while loading menu.')
      setRealtimeStatus('reconnecting')
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    load({ silent: false })
  }, [load])

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load({ silent: true })
      }
    }, MENU_POLL_MS)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        load({ silent: true })
      }
    }
    const handleOnline = () => {
      load({ silent: true })
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('online', handleOnline)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('online', handleOnline)
    }
  }, [load])

  return {
    products,
    loading,
    refreshing,
    error,
    lastUpdated,
    realtimeStatus,
    hasLoaded,
    setProducts,
    reload: () => load({ silent: true }),
  }
}
