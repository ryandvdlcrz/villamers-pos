import { useCallback, useState } from 'react'
import { deleteMenuItem, saveMenuItem, setMenuAvailability } from '../lib/api'
import { validateMenuItemPayload } from '../lib/menu'
import { useMenu } from './useMenu'

export function useMenuManager() {
  const menu = useMenu()
  const { setProducts, reload } = menu

  const [togglingIds, setTogglingIds] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)

  const setAvailability = useCallback(
    async (productIds, nextAvailable, { isBulk = false } = {}) => {
      const ids = Array.isArray(productIds) ? productIds.filter(Boolean) : [productIds].filter(Boolean)
      if (ids.length === 0) {
        return { error: 'No menu items selected.' }
      }

      const idSet = new Set(ids)
      const targetAvailable = Boolean(nextAvailable)
      let snapshot = null

      if (isBulk) {
        setBulkBusy(true)
      } else {
        setTogglingIds((prev) => {
          const next = new Set(prev)
          ids.forEach((id) => next.add(id))
          return next
        })
      }

      setProducts((prev) => {
        snapshot = prev
        return prev.map((product) =>
          idSet.has(product.id) ? { ...product, is_available: targetAvailable } : product
        )
      })

      try {
        const { error: writeError } = await setMenuAvailability(ids, targetAvailable)

        if (writeError) {
          if (snapshot) setProducts(snapshot)
          return { error: writeError }
        }

        await reload()
        return { error: null }
      } catch {
        if (snapshot) setProducts(snapshot)
        return { error: 'Network error while updating item availability.' }
      } finally {
        if (isBulk) {
          setBulkBusy(false)
        } else {
          setTogglingIds((prev) => {
            const next = new Set(prev)
            ids.forEach((id) => next.delete(id))
            return next
          })
        }
      }
    },
    [reload, setProducts]
  )

  const toggleAvailability = useCallback(
    (productId, nextAvailable) => setAvailability([productId], nextAvailable, { isBulk: false }),
    [setAvailability]
  )

  const saveProduct = useCallback(
    async (payload) => {
      const validation = validateMenuItemPayload(payload)
      if (!validation.valid) {
        return { data: null, error: validation.error }
      }

      const { normalized } = validation
      const id = payload?.id || null

      try {
        const { data, error: saveError } = await saveMenuItem({
          id,
          name: normalized.name,
          category: normalized.category,
          base_price: normalized.basePrice,
          description: normalized.description,
          is_available: normalized.isAvailable,
          variants: normalized.variants,
          modifiers: normalized.modifiers,
        })

        if (saveError) {
          return { data: null, error: saveError }
        }

        await reload()
        return { data, error: null }
      } catch {
        return { data: null, error: 'Network error while saving menu item.' }
      }
    },
    [reload]
  )

  const deleteProduct = useCallback(
    async (productId) => {
      if (!productId) return { error: 'Invalid menu item.' }

      try {
        const { error: deleteError } = await deleteMenuItem(productId)

        if (deleteError) {
          return { error: deleteError }
        }

        await reload()
        return { error: null }
      } catch {
        return { error: 'Network error while deleting menu item.' }
      }
    },
    [reload]
  )

  return {
    ...menu,
    togglingIds,
    bulkBusy,
    toggleAvailability,
    setAvailability,
    saveProduct,
    deleteProduct,
  }
}
