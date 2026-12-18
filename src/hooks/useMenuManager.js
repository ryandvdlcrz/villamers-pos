import { useCallback, useState } from 'react'
import { isMissingMenuRpcError, validateMenuItemPayload } from '../lib/menu'
import { supabase } from '../lib/supabase'
import { useMenu } from './useMenu'

async function saveMenuItemFallback({ id, normalized }) {
  const { name, category, basePrice, description, isAvailable, variants, modifiers } = normalized
  let productId = id || null

  if (!productId) {
    const { data: inserted, error: insertError } = await supabase
      .from('products')
      .insert({
        name,
        category,
        base_price: basePrice,
        description,
        is_available: isAvailable,
      })
      .select()
      .single()

    if (insertError) {
      return { data: null, error: insertError.message || 'Could not create menu item.' }
    }
    productId = inserted.id
  } else {
    const { error: updateError } = await supabase
      .from('products')
      .update({
        name,
        category,
        base_price: basePrice,
        description,
        is_available: isAvailable,
      })
      .eq('id', productId)

    if (updateError) {
      return { data: null, error: updateError.message || 'Could not update menu item.' }
    }
  }

  const { data: existingVariants, error: existingVarError } = await supabase
    .from('product_variants')
    .select('id')
    .eq('product_id', productId)

  if (existingVarError) {
    return { data: null, error: existingVarError.message || 'Could not load product sizes.' }
  }

  const existingVarIds = new Set((existingVariants ?? []).map((v) => v.id))
  const keepVarIds = new Set(variants.map((v) => v.id).filter((vid) => vid && existingVarIds.has(vid)))
  const deleteVarIds = [...existingVarIds].filter((vid) => !keepVarIds.has(vid))

  if (deleteVarIds.length > 0) {
    const { error: delVarError } = await supabase
      .from('product_variants')
      .delete()
      .in('id', deleteVarIds)
    if (delVarError) {
      return { data: null, error: delVarError.message || 'Could not remove old sizes.' }
    }
  }

  for (const variant of variants) {
    if (variant.id && keepVarIds.has(variant.id)) {
      const { error: updVarError } = await supabase
        .from('product_variants')
        .update({ variant_name: variant.variant_name, price: variant.price })
        .eq('id', variant.id)
        .eq('product_id', productId)
      if (updVarError) {
        return { data: null, error: updVarError.message || 'Could not update size.' }
      }
    } else {
      const { error: insVarError } = await supabase
        .from('product_variants')
        .insert({
          product_id: productId,
          variant_name: variant.variant_name,
          price: variant.price,
        })
      if (insVarError) {
        return { data: null, error: insVarError.message || 'Could not add size.' }
      }
    }
  }

  const { data: existingModifiers, error: existingModError } = await supabase
    .from('product_modifiers')
    .select('id')
    .eq('product_id', productId)

  if (existingModError) {
    return { data: null, error: existingModError.message || 'Could not load product flavors.' }
  }

  const existingModIds = new Set((existingModifiers ?? []).map((m) => m.id))
  const keepModIds = new Set(modifiers.map((m) => m.id).filter((mid) => mid && existingModIds.has(mid)))
  const deleteModIds = [...existingModIds].filter((mid) => !keepModIds.has(mid))

  if (deleteModIds.length > 0) {
    const { error: delModError } = await supabase
      .from('product_modifiers')
      .delete()
      .in('id', deleteModIds)
    if (delModError) {
      return { data: null, error: delModError.message || 'Could not remove old flavors.' }
    }
  }

  for (const modifier of modifiers) {
    if (modifier.id && keepModIds.has(modifier.id)) {
      const { error: updModError } = await supabase
        .from('product_modifiers')
        .update({ modifier_name: modifier.modifier_name })
        .eq('id', modifier.id)
        .eq('product_id', productId)
      if (updModError) {
        return { data: null, error: updModError.message || 'Could not update flavor.' }
      }
    } else {
      const { error: insModError } = await supabase
        .from('product_modifiers')
        .insert({
          product_id: productId,
          modifier_name: modifier.modifier_name,
        })
      if (insModError) {
        return { data: null, error: insModError.message || 'Could not add flavor.' }
      }
    }
  }

  return { data: { id: productId }, error: null }
}

export function useMenuManager() {
  const menu = useMenu({ channelName: 'admin-menu-live' })
  const { setProducts, reload } = menu

  const [togglingIds, setTogglingIds] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [needsMigration, setNeedsMigration] = useState(false)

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
        let writeError = null
        const { error: rpcError } = await supabase.rpc('set_menu_items_availability', {
          p_product_ids: ids,
          p_is_available: targetAvailable,
        })

        if (rpcError) {
          if (isMissingMenuRpcError(rpcError)) {
            setNeedsMigration(true)
            const { error: fallbackError } = await supabase
              .from('products')
              .update({ is_available: targetAvailable })
              .in('id', ids)
            writeError = fallbackError
          } else {
            writeError = rpcError
          }
        }

        if (writeError) {
          if (snapshot) setProducts(snapshot)
          return { error: writeError.message || 'Could not update item availability.' }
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
        const { data, error: rpcError } = await supabase.rpc('save_menu_item', {
          p_id: id,
          p_name: normalized.name,
          p_category: normalized.category,
          p_base_price: normalized.basePrice,
          p_description: normalized.description,
          p_is_available: normalized.isAvailable,
          p_variants: normalized.variants,
          p_modifiers: normalized.modifiers,
        })

        if (rpcError) {
          if (isMissingMenuRpcError(rpcError)) {
            setNeedsMigration(true)
            const fallbackResult = await saveMenuItemFallback({ id, normalized })
            if (fallbackResult.error) {
              return fallbackResult
            }
            await reload()
            return fallbackResult
          }
          return { data: null, error: rpcError.message || 'Could not save menu item.' }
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
        const { error: rpcError } = await supabase.rpc('delete_menu_item', {
          p_product_id: productId,
        })

        if (rpcError) {
          if (isMissingMenuRpcError(rpcError)) {
            setNeedsMigration(true)
            const { error: fallbackError } = await supabase
              .from('products')
              .delete()
              .eq('id', productId)
            if (fallbackError) {
              return { error: fallbackError.message || 'Could not delete menu item.' }
            }
            await reload()
            return { error: null }
          }
          return { error: rpcError.message || 'Could not delete menu item.' }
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
    needsMigration,
    toggleAvailability,
    setAvailability,
    saveProduct,
    deleteProduct,
  }
}
