import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const MENU_SELECT =
  'id, name, category, base_price, description, is_available, ' +
  'product_variants(id, variant_name, price), ' +
  'product_modifiers(id, modifier_name)'

export function useMenu({ channelName = 'pos-menu-live' } = {}) {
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
      const { data, error: queryError } = await supabase
        .from('products')
        .select(MENU_SELECT)
        .order('category')
        .order('base_price')
        .order('price', { referencedTable: 'product_variants' })
        .order('modifier_name', { referencedTable: 'product_modifiers' })

      if (seq !== requestSeqRef.current) return

      if (queryError) {
        setError(queryError.message || 'Could not load menu.')
      } else {
        setError(null)
        setProducts(data ?? [])
        setLastUpdated(new Date())
        hasLoadedRef.current = true
        setHasLoaded(true)
      }
    } catch {
      if (seq !== requestSeqRef.current) return
      setError('Network error while loading menu.')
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
    let debounceTimer = null
    const scheduleReload = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        load({ silent: true })
      }, 180)
    }

    setRealtimeStatus('connecting')
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        scheduleReload
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'product_variants' },
        scheduleReload
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'product_modifiers' },
        scheduleReload
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live')
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('reconnecting')
        }
      })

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
      if (debounceTimer) clearTimeout(debounceTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('online', handleOnline)
      supabase.removeChannel(channel)
    }
  }, [channelName, load])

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
