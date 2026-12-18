import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { getRangeBounds } from '../lib/sales'

const PAGE_SIZE = 1000
const MAX_PAGES = 20

const ORDER_SELECT =
  'id, ticket_number, business_date, status, order_type, payment_method, ' +
  'total_amount, amount_tendered, change_amount, payment_reference, notes, created_at, ' +
  'order_items(id, product_name, variant_name, selected_modifier, unit_price, quantity, subtotal)'

export function useSalesHistory(range) {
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

    const { queryStartDateKey } = getRangeBounds(range)
    const collected = []
    let fetchError = null

    try {
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const from = page * PAGE_SIZE
        const to = from + PAGE_SIZE - 1
        const { data, error: queryError } = await supabase
          .from('orders')
          .select(ORDER_SELECT)
          .gte('business_date', queryStartDateKey)
          .order('created_at', { ascending: false })
          .range(from, to)

        if (seq !== requestSeqRef.current) return

        if (queryError) {
          fetchError = queryError.message || 'Could not load sales history.'
          break
        }

        const rows = data ?? []
        collected.push(...rows)
        if (rows.length < PAGE_SIZE) break
      }
    } catch {
      if (seq !== requestSeqRef.current) return
      fetchError = 'Network error while loading sales history.'
    }

    if (seq !== requestSeqRef.current) return

    if (fetchError) {
      setError(fetchError)
    } else {
      setError(null)
      setOrders(collected)
      setLastUpdated(new Date())
      hasLoadedRef.current = true
    }

    setLoading(false)
    setRefreshing(false)
  }, [range])

  useEffect(() => {
    load({ silent: false })
  }, [load])

  useEffect(() => {
    let debounceTimer = null

    const scheduleReload = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        load({ silent: true })
      }, 350)
    }

    const channel = supabase
      .channel(`admin-sales-${range}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        scheduleReload
      )
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [load, range])

  const cancelOrder = useCallback(
    async (orderId) => {
      const { error: rpcError } = await supabase.rpc('set_order_status', {
        p_order_id: orderId,
        p_status: 'cancelled',
      })
      if (rpcError) {
        return { error: rpcError.message || 'Could not cancel order.' }
      }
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
  }
}
