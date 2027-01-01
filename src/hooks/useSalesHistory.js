import { useCallback, useEffect, useRef, useState } from 'react'
import { deleteOrder as deleteOrderApi, fetchOrders, setOrderStatus } from '../lib/api'

const SALES_POLL_MS = 8000

export function useSalesHistory() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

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

    const { data, error: fetchError } = await fetchOrders()

    if (seq !== requestSeqRef.current) return

    if (fetchError) {
      setError(fetchError)
    } else {
      setError(null)
      setOrders(data ?? [])
      setLastUpdated(new Date())
      hasLoadedRef.current = true
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    load({ silent: false })
  }, [load])

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load({ silent: true })
      }
    }, SALES_POLL_MS)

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

  const cancelOrder = useCallback(
    async (orderId) => {
      const { error: cancelError } = await setOrderStatus(orderId, 'cancelled')
      if (cancelError) {
        return { error: cancelError }
      }
      await load({ silent: true })
      return { error: null }
    },
    [load]
  )

  const deleteOrder = useCallback(
    async (orderId) => {
      const { error: deleteError } = await deleteOrderApi(orderId)
      if (deleteError) {
        return { error: deleteError }
      }
      setOrders((prev) => prev.filter((o) => o.id !== orderId))
      await load({ silent: true })
      return { error: null }
    },
    [load]
  )

  return {
    orders,
    loading,
    refreshing,
    error,
    lastUpdated,
    reload: () => load({ silent: true }),
    cancelOrder,
    deleteOrder,
  }
}

export function useDaySalesHistory(dateKey) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const requestSeqRef = useRef(0)
  const isValidDate = typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)

  const load = useCallback(async ({ silent = false } = {}) => {
    const seq = ++requestSeqRef.current

    if (!isValidDate) {
      setOrders([])
      setLoading(false)
      setError(null)
      return
    }

    if (!silent) setLoading(true)

    const { data, error: fetchError } = await fetchOrders({ date: dateKey })

    if (seq !== requestSeqRef.current) return

    if (fetchError) {
      setError(fetchError)
    } else {
      setError(null)
      setOrders(data ?? [])
    }

    setLoading(false)
  }, [dateKey, isValidDate])

  useEffect(() => {
    load({ silent: false })
  }, [load])

  useEffect(() => {
    if (!isValidDate) return undefined

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load({ silent: true })
      }
    }, SALES_POLL_MS)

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
  }, [isValidDate, load])

  return {
    orders,
    loading,
    error,
    reload: () => load({ silent: true }),
  }
}
