export const MENU_CATEGORIES = [
  {
    id: 'pizza',
    label: '11-inch Pizzas',
    shortLabel: 'Pizza',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    id: 'sides',
    label: 'Sides',
    shortLabel: 'Sides',
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
  },
]

export const MENU_CATEGORY_MAP = Object.fromEntries(
  MENU_CATEGORIES.map((category) => [category.id, category])
)

export const AVAILABILITY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Available' },
  { id: 'sold_out', label: 'Sold Out' },
]

export function computeMenuSummary(products) {
  const list = Array.isArray(products) ? products : []
  let availableCount = 0
  let soldOutCount = 0
  let pizzaCount = 0
  let pizzaAvailableCount = 0
  let pizzaSoldOutCount = 0
  let sidesCount = 0
  let sidesAvailableCount = 0
  let sidesSoldOutCount = 0
  let withOptionsCount = 0

  for (const product of list) {
    const isAvailable = product?.is_available !== false
    if (isAvailable) availableCount += 1
    else soldOutCount += 1

    if (product?.category === 'pizza') {
      pizzaCount += 1
      if (isAvailable) pizzaAvailableCount += 1
      else pizzaSoldOutCount += 1
    } else if (product?.category === 'sides') {
      sidesCount += 1
      if (isAvailable) sidesAvailableCount += 1
      else sidesSoldOutCount += 1
    }

    if ((product?.product_variants?.length ?? 0) > 0 || (product?.product_modifiers?.length ?? 0) > 0) {
      withOptionsCount += 1
    }
  }

  return {
    totalCount: list.length,
    availableCount,
    soldOutCount,
    pizzaCount,
    pizzaAvailableCount,
    pizzaSoldOutCount,
    sidesCount,
    sidesAvailableCount,
    sidesSoldOutCount,
    withOptionsCount,
  }
}

export function filterMenuProducts(
  products,
  { search = '', category = 'all', availability = 'all' } = {}
) {
  const list = Array.isArray(products) ? products : []
  const query = search.trim().toLowerCase()

  return list.filter((product) => {
    if (category !== 'all' && product.category !== category) {
      return false
    }

    const isAvailable = product.is_available !== false
    if (availability === 'available' && !isAvailable) return false
    if (availability === 'sold_out' && isAvailable) return false

    if (!query) return true

    const variantNames = (product.product_variants ?? []).map((v) => v.variant_name ?? '')
    const modifierNames = (product.product_modifiers ?? []).map((m) => m.modifier_name ?? '')
    const categoryLabel = MENU_CATEGORY_MAP[product.category]?.label ?? product.category ?? ''

    const haystack = [
      product.name,
      product.description,
      product.category,
      categoryLabel,
      ...variantNames,
      ...modifierNames,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(query)
  })
}

export function validateMenuItemPayload({
  name,
  category,
  basePrice,
  description = '',
  isAvailable = true,
  variants = [],
  modifiers = [],
}) {
  const trimmedName = typeof name === 'string' ? name.trim() : ''
  if (!trimmedName) {
    return { valid: false, error: 'Item name is required.', normalized: null }
  }

  if (category !== 'pizza' && category !== 'sides') {
    return { valid: false, error: 'Select a valid category.', normalized: null }
  }

  if (!Array.isArray(variants) || !Array.isArray(modifiers)) {
    return { valid: false, error: 'Invalid sizes or flavors list.', normalized: null }
  }

  const normalizedVariants = []
  const seenVariants = new Set()

  for (const variant of variants) {
    const variantName = typeof variant?.variant_name === 'string' ? variant.variant_name.trim() : ''
    if (!variantName) {
      return { valid: false, error: 'Every size/option needs a name.', normalized: null }
    }
    const key = variantName.toLowerCase()
    if (seenVariants.has(key)) {
      return { valid: false, error: `Duplicate size/option: ${variantName}`, normalized: null }
    }
    seenVariants.add(key)

    const rawPrice = variant?.price
    if (rawPrice === '' || rawPrice === null || rawPrice === undefined) {
      return { valid: false, error: `Enter a price for "${variantName}".`, normalized: null }
    }
    const parsedPrice = Number(rawPrice)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return {
        valid: false,
        error: `Price for "${variantName}" must be 0 or greater.`,
        normalized: null,
      }
    }

    const roundedPrice = Math.round(parsedPrice * 100) / 100
    normalizedVariants.push({
      ...(variant?.id ? { id: variant.id } : {}),
      variant_name: variantName,
      price: roundedPrice,
    })
  }

  const normalizedModifiers = []
  const seenModifiers = new Set()

  for (const modifier of modifiers) {
    const modifierName =
      typeof modifier?.modifier_name === 'string' ? modifier.modifier_name.trim() : ''
    if (!modifierName) {
      return { valid: false, error: 'Every flavor needs a name.', normalized: null }
    }
    const key = modifierName.toLowerCase()
    if (seenModifiers.has(key)) {
      return { valid: false, error: `Duplicate flavor: ${modifierName}`, normalized: null }
    }
    seenModifiers.add(key)

    normalizedModifiers.push({
      ...(modifier?.id ? { id: modifier.id } : {}),
      modifier_name: modifierName,
    })
  }

  let effectiveBasePrice = 0
  if (normalizedVariants.length > 0) {
    effectiveBasePrice = Math.min(...normalizedVariants.map((v) => v.price))
  } else {
    if (basePrice === '' || basePrice === null || basePrice === undefined) {
      return { valid: false, error: 'Price is required.', normalized: null }
    }
    const parsedBase = Number(basePrice)
    if (!Number.isFinite(parsedBase) || parsedBase < 0) {
      return { valid: false, error: 'Price must be 0 or greater.', normalized: null }
    }
    effectiveBasePrice = Math.round(parsedBase * 100) / 100
  }

  const trimmedDescription = typeof description === 'string' ? description.trim() : ''

  return {
    valid: true,
    error: null,
    normalized: {
      name: trimmedName,
      category,
      basePrice: effectiveBasePrice,
      description: trimmedDescription || null,
      isAvailable: Boolean(isAvailable),
      variants: normalizedVariants,
      modifiers: normalizedModifiers,
    },
  }
}

export function isMissingMenuRpcError(err) {
  if (!err) return false
  if (err.code === 'PGRST202' || err.code === '42883') return true
  const msg = String(err.message || '').toLowerCase()
  const mentionsRpc =
    msg.includes('save_menu_item') ||
    msg.includes('set_menu_items_availability') ||
    msg.includes('delete_menu_item')
  return (
    mentionsRpc &&
    (msg.includes('could not find') || msg.includes('does not exist') || msg.includes('schema cache'))
  )
}
