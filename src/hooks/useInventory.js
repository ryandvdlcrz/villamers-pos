import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchInventory,
  recordInventoryMovement,
  saveInventoryItem,
  setInventoryItemActive,
} from '../lib/api'

const INVENTORY_POLL_MS = 10000

export function useInventory() {
  const [items, setItems] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [missingSchema, setMissingSchema] = useState(false)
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

    try {
      const { data, error: queryError, code } = await fetchInventory()

      if (seq !== requestSeqRef.current) return

      if (queryError) {
        if (code === 'SCHEMA_MISSING') {
          setMissingSchema(true)
          setError(null)
          setItems([])
          setMovements([])
        } else {
          setMissingSchema(false)
          setError(queryError)
        }
      } else {
        setMissingSchema(false)
        setError(null)
        setItems(data?.items ?? [])
        setMovements(data?.movements ?? [])
        setLastUpdated(new Date())
        hasLoadedRef.current = true
      }
    } catch {
      if (seq !== requestSeqRef.current) return
      setError('Network error while loading inventory.')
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
    if (missingSchema) return undefined

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load({ silent: true })
      }
    }, INVENTORY_POLL_MS)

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
  }, [load, missingSchema])

  const saveItem = useCallback(
    async ({
      id = null,
      name,
      category,
      unit,
      minStock,
      parStock = null,
      defaultSupplier = null,
      notes = null,
      initialStock = 0,
      initialTotalCost = null,
    }) => {
      const { data, error: saveError } = await saveInventoryItem({
        id: id || null,
        name,
        category,
        unit,
        min_stock: Number(minStock ?? 0),
        par_stock: parStock === '' || parStock == null ? null : Number(parStock),
        default_supplier: defaultSupplier?.trim() || null,
        notes: notes?.trim() || null,
        initial_stock: id ? 0 : Number(initialStock ?? 0),
        initial_total_cost:
          id || initialTotalCost === '' || initialTotalCost == null
            ? null
            : Number(initialTotalCost),
      })

      if (saveError) {
        return { data: null, error: saveError }
      }

      await load({ silent: true })
      return { data, error: null }
    },
    [load]
  )

  const setItemActive = useCallback(
    async (itemId, isActive) => {
      const { data, error: updateError } = await setInventoryItemActive(itemId, Boolean(isActive))

      if (updateError) {
        return { data: null, error: updateError }
      }

      await load({ silent: true })
      return { data, error: null }
    },
    [load]
  )

  const recordMovement = useCallback(
    async ({
      itemId,
      movementType,
      quantityDelta,
      totalCost = null,
      supplier = null,
      reason = null,
      expiryDate = null,
      notes = null,
    }) => {
      const { data, error: moveError } = await recordInventoryMovement({
        item_id: itemId,
        movement_type: movementType,
        quantity_delta: Number(quantityDelta),
        total_cost: totalCost === '' || totalCost == null ? null : Number(totalCost),
        supplier: supplier?.trim() || null,
        reason: reason?.trim() || null,
        expiry_date: expiryDate?.trim() || null,
        notes: notes?.trim() || null,
      })

      if (moveError) {
        return { data: null, error: moveError }
      }

      await load({ silent: true })
      return { data, error: null }
    },
    [load]
  )

  return {
    items,
    movements,
    loading,
    refreshing,
    error,
    missingSchema,
    lastUpdated,
    reload: () => load({ silent: true }),
    saveItem,
    setItemActive,
    recordMovement,
  }
}
