import { useCallback, useMemo, useState } from 'react'
import {
  calculateCartSummary,
  getUnitPrice,
  makeLineKey,
  MAX_ITEM_QUANTITY,
  reconcileCartWithMenu,
} from '../lib/order'

function clampQuantity(qty) {
  const n = Math.trunc(Number(qty))
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(MAX_ITEM_QUANTITY, n)
}

export function useCart() {
  const [items, setItems] = useState([])
  const [orderType, setOrderType] = useState('take_out')
  const [notes, setNotes] = useState('')

  const addItem = useCallback((product, variant = null, modifier = null, quantity = 1) => {
    const qtyToAdd = clampQuantity(quantity)
    const variantId = variant?.id ?? null
    const modifierId = modifier?.id ?? null
    const key = makeLineKey(product.id, variantId, modifierId)
    const unitPrice = getUnitPrice(product, variant)

    setItems((prev) => {
      const idx = prev.findIndex((item) => item.key === key)
      if (idx === -1) {
        return [
          ...prev,
          {
            key,
            productId: product.id,
            productName: product.name,
            variantId,
            variantName: variant?.variant_name ?? null,
            modifierId,
            modifierName: modifier?.modifier_name ?? null,
            unitPrice,
            quantity: qtyToAdd,
            unavailableReason: null,
          },
        ]
      }
      return prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              unitPrice,
              unavailableReason: null,
              quantity: Math.min(MAX_ITEM_QUANTITY, item.quantity + qtyToAdd),
            }
          : item
      )
    })
  }, [])

  const toggleItem = useCallback((product, variant = null, modifier = null, quantity = 1) => {
    const qtyToAdd = clampQuantity(quantity)
    const variantId = variant?.id ?? null
    const modifierId = modifier?.id ?? null
    const key = makeLineKey(product.id, variantId, modifierId)
    const unitPrice = getUnitPrice(product, variant)

    setItems((prev) => {
      if (prev.some((item) => item.key === key)) {
        return prev.filter((item) => item.key !== key)
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName: product.name,
          variantId,
          variantName: variant?.variant_name ?? null,
          modifierId,
          modifierName: modifier?.modifier_name ?? null,
          unitPrice,
          quantity: qtyToAdd,
          unavailableReason: null,
        },
      ]
    })
  }, [])

  const setQuantity = useCallback((key, nextQty) => {
    const parsed = Math.trunc(Number(nextQty))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setItems((prev) => prev.filter((item) => item.key !== key))
      return
    }
    const clamped = Math.min(MAX_ITEM_QUANTITY, parsed)
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, quantity: clamped } : item))
    )
  }, [])

  const removeItem = useCallback((key) => {
    setItems((prev) => prev.filter((item) => item.key !== key))
  }, [])

  const removeUnavailableItems = useCallback(() => {
    setItems((prev) => prev.filter((item) => !item.unavailableReason))
  }, [])

  const syncWithMenu = useCallback((products) => {
    setItems((prev) => {
      const { items: nextItems, changed } = reconcileCartWithMenu(prev, products)
      return changed ? nextItems : prev
    })
  }, [])

  const clearCart = useCallback(() => {
    setItems([])
    setNotes('')
    setOrderType('take_out')
  }, [])

  const summary = useMemo(() => calculateCartSummary(items), [items])

  const unavailableCount = useMemo(
    () => items.filter((item) => Boolean(item.unavailableReason)).length,
    [items]
  )

  const productQuantities = useMemo(() => {
    const counts = {}
    for (const item of items) {
      counts[item.productId] = (counts[item.productId] ?? 0) + item.quantity
    }
    return counts
  }, [items])

  return {
    items,
    orderType,
    setOrderType,
    notes,
    setNotes,
    addItem,
    toggleItem,
    setQuantity,
    removeItem,
    removeUnavailableItems,
    syncWithMenu,
    clearCart,
    itemCount: summary.itemCount,
    total: summary.total,
    totalCents: summary.totalCents,
    unavailableCount,
    productQuantities,
  }
}
