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
  card: 'Card',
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
