import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { isMissingInventorySchemaError } from '../lib/inventory'

const ITEM_SELECT =
  'id, name, category, unit, current_stock, min_stock, par_stock, last_unit_cost, default_supplier, notes, is_active, created_at, updated_at'

const MOVEMENT_SELECT =
  'id, item_id, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost, total_cost, supplier, reason, expiry_date, notes, business_date, created_at, inventory_items(name, unit, category)'

const MOVEMENT_LIMIT = 500

function isMissingSchemaResponse(err) {
  if (!err) return false
  if (err.code === 'PGRST205' || err.code === '42P01') return true
  return isMissingInventorySchemaError(err.message || '')
}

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
      const [itemsRes, movementsRes] = await Promise.all([
        supabase
          .from('inventory_items')
          .select(ITEM_SELECT)
          .order('name', { ascending: true }),
        supabase
          .from('inventory_movements')
          .select(MOVEMENT_SELECT)
          .order('created_at', { ascending: false })
          .limit(MOVEMENT_LIMIT),
      ])

      if (seq !== requestSeqRef.current) return

      const queryError = itemsRes.error || movementsRes.error
      if (queryError) {
        if (isMissingSchemaResponse(queryError)) {
          setMissingSchema(true)
          setError(null)
          setItems([])
          setMovements([])
        } else {
          setMissingSchema(false)
          setError(queryError.message || 'Could not load inventory.')
        }
      } else {
        setMissingSchema(false)
        setError(null)
        setItems(itemsRes.data ?? [])
        setMovements(movementsRes.data ?? [])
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

    let debounceTimer = null
    const scheduleReload = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        load({ silent: true })
      }, 350)
    }

    const channel = supabase
      .channel('admin-inventory')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_items' },
        scheduleReload
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_movements' },
        scheduleReload
      )
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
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
      const { data, error: rpcError } = await supabase.rpc('save_inventory_item', {
        p_id: id || null,
        p_name: name,
        p_category: category,
        p_unit: unit,
        p_min_stock: Number(minStock ?? 0),
        p_par_stock: parStock === '' || parStock == null ? null : Number(parStock),
        p_default_supplier: defaultSupplier?.trim() || null,
        p_notes: notes?.trim() || null,
        p_initial_stock: id ? 0 : Number(initialStock ?? 0),
        p_initial_total_cost:
          id || initialTotalCost === '' || initialTotalCost == null
            ? null
            : Number(initialTotalCost),
      })

      if (rpcError) {
        return { data: null, error: rpcError.message || 'Could not save inventory item.' }
      }

      await load({ silent: true })
      return { data, error: null }
    },
    [load]
  )

  const setItemActive = useCallback(
    async (itemId, isActive) => {
      const { data, error: rpcError } = await supabase.rpc('set_inventory_item_active', {
        p_item_id: itemId,
        p_is_active: Boolean(isActive),
      })

      if (rpcError) {
        return { data: null, error: rpcError.message || 'Could not update item status.' }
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
      const { data, error: rpcError } = await supabase.rpc('record_inventory_movement', {
        p_item_id: itemId,
        p_movement_type: movementType,
        p_quantity_delta: Number(quantityDelta),
        p_total_cost: totalCost === '' || totalCost == null ? null : Number(totalCost),
        p_supplier: supplier?.trim() || null,
        p_reason: reason?.trim() || null,
        p_expiry_date: expiryDate?.trim() || null,
        p_notes: notes?.trim() || null,
      })

      if (rpcError) {
        return { data: null, error: rpcError.message || 'Could not record stock movement.' }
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
