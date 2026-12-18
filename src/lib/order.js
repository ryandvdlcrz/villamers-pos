export const CATEGORY_LABEL = {
  pizza: '11-inch Pizzas',
  sides: 'Sides',
}

export const ORDER_TYPE_LABEL = {
  take_out: 'Take Out',
  dine_in: 'Dine In',
}

export const PAYMENT_METHOD_LABEL = {
  cash: 'Cash',
  gcash: 'GCash',
}

export const MAX_ITEM_QUANTITY = 99

export function toCentavos(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

export function fromCentavos(cents) {
  return Math.round(cents) / 100
}

export function makeLineKey(productId, variantId, modifierId) {
  return `${productId}::${variantId ?? ''}::${modifierId ?? ''}`
}

export function getUnitPrice(product, variant) {
  return Number(variant ? variant.price : product.base_price)
}

export function getDisplayPrice(product) {
  const variants = product?.product_variants ?? []
  if (variants.length === 0) {
    return { price: Number(product.base_price), isFrom: false }
  }
  const minPrice = Math.min(...variants.map((v) => Number(v.price)))
  return { price: minPrice, isFrom: true }
}

export function calculateCartSummary(items) {
  let itemCount = 0
  let totalCents = 0
  for (const item of items) {
    itemCount += item.quantity
    totalCents += toCentavos(item.unitPrice) * item.quantity
  }
  return {
    itemCount,
    totalCents,
    total: fromCentavos(totalCents),
  }
}

export function buildCreateOrderArgs({
  orderType,
  paymentMethod,
  items,
  notes,
  amountTendered,
  paymentReference,
}) {
  const trimmedNotes = typeof notes === 'string' ? notes.trim() : ''
  const trimmedRef = typeof paymentReference === 'string' ? paymentReference.trim() : ''

  let parsedTendered = null
  if (paymentMethod === 'cash' && amountTendered !== '' && amountTendered !== null && amountTendered !== undefined) {
    const n = Number(amountTendered)
    if (Number.isFinite(n)) {
      parsedTendered = fromCentavos(toCentavos(n))
    }
  }

  return {
    p_order_type: orderType,
    p_payment_method: paymentMethod,
    p_items: items.map((item) => ({
      product_id: item.productId,
      variant_id: item.variantId || null,
      modifier_id: item.modifierId || null,
      quantity: item.quantity,
    })),
    p_notes: trimmedNotes ? trimmedNotes : null,
    p_amount_tendered: parsedTendered,
    p_payment_reference: paymentMethod !== 'cash' && trimmedRef ? trimmedRef : null,
  }
}

export function getQuickTenderAmounts(total) {
  const totalCents = toCentavos(total)
  if (totalCents <= 0) return []

  const next50 = Math.floor(totalCents / 5000 + 1) * 50
  const next100 = Math.floor(totalCents / 10000 + 1) * 100
  const standardBills = [100, 200, 500, 1000, 1500, 2000]

  const candidates = new Set([next50, next100, ...standardBills])
  return [...candidates]
    .filter((amount) => toCentavos(amount) > totalCents)
    .sort((a, b) => a - b)
    .slice(0, 4)
}

export function reconcileCartWithMenu(cartItems, products) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return {
      items: cartItems,
      changed: false,
      priceChangedItems: [],
      newlyUnavailableItems: [],
    }
  }

  const productById = new Map((products ?? []).map((p) => [p.id, p]))
  let changed = false
  const priceChangedItems = []
  const newlyUnavailableItems = []

  const nextItems = cartItems.map((item) => {
    const product = productById.get(item.productId)
    let unavailableReason = null
    let nextProductName = item.productName
    let nextVariantName = item.variantName ?? null
    let nextModifierName = item.modifierName ?? null
    let nextUnitPrice = item.unitPrice

    if (!product) {
      unavailableReason = 'Removed from menu'
    } else {
      nextProductName = product.name
      const variants = product.product_variants ?? []
      const modifiers = product.product_modifiers ?? []
      const variant = item.variantId
        ? variants.find((v) => v.id === item.variantId) ?? null
        : null
      const modifier = item.modifierId
        ? modifiers.find((m) => m.id === item.modifierId) ?? null
        : null

      if (product.is_available === false) {
        unavailableReason = 'Sold out'
      } else if (variants.length > 0 && !variant) {
        unavailableReason = 'Size no longer available'
      } else if (variants.length === 0 && item.variantId) {
        unavailableReason = 'Options changed'
      } else if (modifiers.length > 0 && !modifier) {
        unavailableReason = 'Flavor no longer available'
      } else if (modifiers.length === 0 && item.modifierId) {
        unavailableReason = 'Options changed'
      } else {
        nextVariantName = variant?.variant_name ?? null
        nextModifierName = modifier?.modifier_name ?? null
        nextUnitPrice = getUnitPrice(product, variant)
      }
    }

    const prevReason = item.unavailableReason ?? null
    if (unavailableReason && !prevReason) {
      newlyUnavailableItems.push(nextProductName)
    }
    if (!unavailableReason && toCentavos(nextUnitPrice) !== toCentavos(item.unitPrice)) {
      priceChangedItems.push(nextProductName)
    }

    const lineChanged =
      unavailableReason !== prevReason ||
      nextProductName !== item.productName ||
      nextVariantName !== (item.variantName ?? null) ||
      nextModifierName !== (item.modifierName ?? null) ||
      toCentavos(nextUnitPrice) !== toCentavos(item.unitPrice)

    if (!lineChanged) {
      return item
    }

    changed = true
    return {
      ...item,
      productName: nextProductName,
      variantName: nextVariantName,
      modifierName: nextModifierName,
      unitPrice: nextUnitPrice,
      unavailableReason,
    }
  })

  return {
    items: changed ? nextItems : cartItems,
    changed,
    priceChangedItems,
    newlyUnavailableItems,
  }
}
