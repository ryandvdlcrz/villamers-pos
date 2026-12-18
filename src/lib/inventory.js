import { formatManilaDate, formatManilaTime } from './format.js'
import { addDaysToDateKey, getManilaDateKey } from './sales.js'

export const INVENTORY_CATEGORIES = [
  { id: 'dough_sauce', label: 'Dough & Sauce', badge: 'border-amber-200 bg-amber-50 text-amber-800' },
  { id: 'dairy', label: 'Dairy & Cheese', badge: 'border-yellow-200 bg-yellow-50 text-yellow-800' },
  { id: 'meats', label: 'Meats', badge: 'border-rose-200 bg-rose-50 text-rose-800' },
  { id: 'produce', label: 'Produce', badge: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  { id: 'sides', label: 'Sides', badge: 'border-orange-200 bg-orange-50 text-orange-800' },
  { id: 'seasonings', label: 'Seasonings', badge: 'border-purple-200 bg-purple-50 text-purple-800' },
  { id: 'packaging', label: 'Packaging', badge: 'border-sky-200 bg-sky-50 text-sky-800' },
  { id: 'other', label: 'Other Supplies', badge: 'border-stone-200 bg-stone-100 text-stone-700' },
]

export const INVENTORY_CATEGORY_MAP = Object.fromEntries(
  INVENTORY_CATEGORIES.map((category) => [category.id, category])
)

export const PERISHABLE_INVENTORY_CATEGORIES = new Set([
  'dough_sauce',
  'dairy',
  'meats',
  'produce',
  'sides',
])

export const EXPIRING_SOON_DAYS = 3

export function isPerishableCategory(category) {
  return PERISHABLE_INVENTORY_CATEGORIES.has(category)
}

export const INVENTORY_UNITS = [
  { id: 'g', label: 'Grams (g)' },
  { id: 'kg', label: 'Kilograms (kg)' },
  { id: 'ml', label: 'Milliliters (ml)' },
  { id: 'l', label: 'Liters (l)' },
  { id: 'pcs', label: 'Pieces (pcs)' },
  { id: 'packs', label: 'Packs' },
  { id: 'bottles', label: 'Bottles' },
  { id: 'boxes', label: 'Boxes' },
]

export const MOVEMENT_TYPES = {
  stock_in: {
    id: 'stock_in',
    label: 'Stock In',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  waste: {
    id: 'waste',
    label: 'Waste',
    badge: 'border-red-200 bg-red-50 text-red-700',
  },
  adjustment: {
    id: 'adjustment',
    label: 'Adjustment',
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  sale_deduction: {
    id: 'sale_deduction',
    label: 'Sale Deduction',
    badge: 'border-stone-200 bg-stone-100 text-stone-700',
  },
  cancel_return: {
    id: 'cancel_return',
    label: 'Cancel Return',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
}

export const WASTE_REASONS = [
  'Burnt / Overcooked',
  'Expired / Spoiled',
  'Dropped / Damaged',
  'Staff Meal',
  'Quality Reject',
  'Other',
]

export const STOCK_STATUS_META = {
  out: {
    label: 'Out of Stock',
    badge: 'border-red-200 bg-red-50 text-red-700',
    bar: 'bg-red-600',
    rank: 0,
  },
  low: {
    label: 'Low Stock',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    bar: 'bg-amber-500',
    rank: 1,
  },
  ok: {
    label: 'In Stock',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    bar: 'bg-emerald-600',
    rank: 2,
  },
}

export function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export function getStockStatus(item) {
  const current = toNumber(item?.current_stock, 0)
  const min = toNumber(item?.min_stock, 0)
  if (current <= 0) return 'out'
  if (min > 0 && current <= min) return 'low'
  return 'ok'
}

export function formatNumber(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '0'
  const rounded = Math.round(n * 1000) / 1000
  const normalized = Object.is(rounded, -0) ? 0 : rounded
  return normalized.toLocaleString('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })
}

export function formatQuantity(value, unit) {
  const qtyText = formatNumber(value)
  return unit ? `${qtyText} ${unit}` : qtyText
}

export function formatSignedQuantity(delta, unit) {
  const n = toNumber(delta, 0)
  const sign = n > 0 ? '+' : n < 0 ? '-' : ''
  const absText = formatNumber(Math.abs(n))
  return unit ? `${sign}${absText} ${unit}` : `${sign}${absText}`
}

function normalizeDateKey(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return ''
  const [year, month, day] = trimmed.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return ''
  }
  return trimmed
}

export function diffDateKeysInDays(fromDateKey, toDateKey) {
  const fromNorm = normalizeDateKey(fromDateKey)
  const toNorm = normalizeDateKey(toDateKey)
  if (!fromNorm || !toNorm) return null
  const [fy, fm, fd] = fromNorm.split('-').map(Number)
  const [ty, tm, td] = toNorm.split('-').map(Number)
  const fromUtc = Date.UTC(fy, fm - 1, fd)
  const toUtc = Date.UTC(ty, tm - 1, td)
  return Math.round((toUtc - fromUtc) / 86_400_000)
}

export function formatExpiryRelativeLabel(daysUntilExpiry) {
  if (daysUntilExpiry < -1) return `Expired ${Math.abs(daysUntilExpiry)}d ago`
  if (daysUntilExpiry === -1) return 'Expired yesterday'
  if (daysUntilExpiry === 0) return 'Expires today'
  if (daysUntilExpiry === 1) return 'Expires tomorrow'
  return `Expires in ${daysUntilExpiry}d`
}

export function getExpiringStockAlerts(
  items,
  movements,
  { referenceDate = new Date(), withinDays = EXPIRING_SOON_DAYS } = {}
) {
  const todayKey = getManilaDateKey(referenceDate)
  if (!todayKey) return []

  const movementsByItemId = new Map()
  ;(movements ?? []).forEach((mov, index) => {
    if (!mov?.item_id) return
    let list = movementsByItemId.get(mov.item_id)
    if (!list) {
      list = []
      movementsByItemId.set(mov.item_id, list)
    }
    list.push({ mov, index })
  })

  for (const list of movementsByItemId.values()) {
    list.sort((a, b) => {
      const timeA = Date.parse(a.mov?.created_at ?? '') || 0
      const timeB = Date.parse(b.mov?.created_at ?? '') || 0
      if (timeB !== timeA) return timeB - timeA
      return a.index - b.index
    })
  }

  const alerts = []

  for (const item of items ?? []) {
    if (item?.is_active === false) continue
    if (!isPerishableCategory(item?.category)) continue
    const currentStock = toNumber(item?.current_stock, 0)
    if (currentStock <= 0) continue

    const itemMovements = movementsByItemId.get(item.id)
    if (!itemMovements || itemMovements.length === 0) continue

    let remaining = currentStock
    const activeBatches = []

    for (const { mov } of itemMovements) {
      if (remaining <= 0) break
      if (toNumber(mov.quantity_after, 0) <= 0) break

      const delta = toNumber(mov.quantity_delta, 0)
      if (delta > 0) {
        const expiryDate =
          mov.movement_type === 'stock_in' ? normalizeDateKey(mov.expiry_date) : ''
        if (expiryDate) {
          activeBatches.push({
            expiryDate,
            estimatedQuantity: Math.round(Math.min(remaining, delta) * 1000) / 1000,
            movementId: mov.id,
          })
        }
        remaining = Math.round((remaining - delta) * 1000) / 1000
      }

      if (toNumber(mov.quantity_before, 0) <= 0) break
    }

    const expiringBatches = []
    for (const batch of activeBatches) {
      const daysUntilExpiry = diffDateKeysInDays(todayKey, batch.expiryDate)
      if (daysUntilExpiry !== null && daysUntilExpiry <= withinDays) {
        expiringBatches.push({ ...batch, daysUntilExpiry })
      }
    }

    if (expiringBatches.length === 0) continue

    expiringBatches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
    const soonest = expiringBatches[0]
    let estimatedQuantity = 0
    for (const batch of expiringBatches) {
      if (batch.expiryDate === soonest.expiryDate) {
        estimatedQuantity += batch.estimatedQuantity
      }
    }
    estimatedQuantity = Math.round(estimatedQuantity * 1000) / 1000

    const severity =
      soonest.daysUntilExpiry < 0
        ? 'expired'
        : soonest.daysUntilExpiry === 0
          ? 'today'
          : 'soon'

    alerts.push({
      item,
      itemId: item.id,
      expiryDate: soonest.expiryDate,
      daysUntilExpiry: soonest.daysUntilExpiry,
      severity,
      estimatedQuantity,
      expiringBatchCount: expiringBatches.length,
      movementId: soonest.movementId,
    })
  }

  return alerts.sort((a, b) => {
    if (a.daysUntilExpiry !== b.daysUntilExpiry) {
      return a.daysUntilExpiry - b.daysUntilExpiry
    }
    return String(a.item?.name ?? '').localeCompare(String(b.item?.name ?? ''), 'en', {
      sensitivity: 'base',
    })
  })
}

export function computeInventorySummary(items, movements, referenceDate = new Date()) {
  let activeCount = 0
  let archivedCount = 0
  let outCount = 0
  let lowCount = 0
  let okCount = 0
  let estimatedStockValueCents = 0

  for (const item of items ?? []) {
    if (item?.is_active === false) {
      archivedCount += 1
      continue
    }
    activeCount += 1
    const status = getStockStatus(item)
    if (status === 'out') outCount += 1
    else if (status === 'low') lowCount += 1
    else okCount += 1

    const current = toNumber(item.current_stock, 0)
    const unitCost = item.last_unit_cost != null ? toNumber(item.last_unit_cost, NaN) : NaN
    if (current > 0 && Number.isFinite(unitCost) && unitCost >= 0) {
      estimatedStockValueCents += Math.round(current * unitCost * 100)
    }
  }

  const todayKey = getManilaDateKey(referenceDate)
  const windowStartKey = todayKey ? addDaysToDateKey(todayKey, -29) : ''
  let restockSpend30dCents = 0
  let wasteCount30d = 0

  for (const movement of movements ?? []) {
    const bizDate =
      typeof movement?.business_date === 'string' && movement.business_date
        ? movement.business_date
        : getManilaDateKey(movement?.created_at)

    if (windowStartKey && bizDate && bizDate < windowStartKey) continue

    if (movement?.movement_type === 'stock_in' && movement.total_cost != null) {
      const cost = toNumber(movement.total_cost, NaN)
      if (Number.isFinite(cost) && cost >= 0) {
        restockSpend30dCents += Math.round(cost * 100)
      }
    } else if (movement?.movement_type === 'waste') {
      wasteCount30d += 1
    }
  }

  return {
    activeCount,
    archivedCount,
    outCount,
    lowCount,
    okCount,
    alertCount: outCount + lowCount,
    estimatedStockValue: Math.round(estimatedStockValueCents) / 100,
    restockSpend30d: Math.round(restockSpend30dCents) / 100,
    wasteCount30d,
  }
}

export function filterInventoryItems(
  items,
  {
    search = '',
    category = 'all',
    status = 'all',
    showArchived = false,
    expiringItemIds = null,
  } = {}
) {
  const query = typeof search === 'string' ? search.trim().toLowerCase() : ''
  const expiringSet =
    expiringItemIds instanceof Set
      ? expiringItemIds
      : Array.isArray(expiringItemIds)
        ? new Set(expiringItemIds)
        : null

  const filtered = (items ?? []).filter((item) => {
    const isActive = item?.is_active !== false
    if (!showArchived && !isActive) return false
    if (category !== 'all' && item.category !== category) return false

    if (status !== 'all') {
      if (!isActive) return false
      if (status === 'expiring') {
        if (!expiringSet?.has(item.id)) return false
      } else {
        const itemStatus = getStockStatus(item)
        if (status === 'alerts' && itemStatus !== 'out' && itemStatus !== 'low') return false
        if (status !== 'alerts' && itemStatus !== status) return false
      }
    }

    if (query) {
      const nameMatch = (item.name ?? '').toLowerCase().includes(query)
      const supplierMatch = (item.default_supplier ?? '').toLowerCase().includes(query)
      const notesMatch = (item.notes ?? '').toLowerCase().includes(query)
      const categoryLabel = (INVENTORY_CATEGORY_MAP[item.category]?.label ?? '').toLowerCase()
      const categoryMatch = categoryLabel.includes(query)
      if (!nameMatch && !supplierMatch && !notesMatch && !categoryMatch) return false
    }

    return true
  })

  return filtered.sort((a, b) => {
    const aActive = a?.is_active !== false
    const bActive = b?.is_active !== false
    if (aActive !== bActive) return aActive ? -1 : 1

    const aRank = STOCK_STATUS_META[getStockStatus(a)]?.rank ?? 9
    const bRank = STOCK_STATUS_META[getStockStatus(b)]?.rank ?? 9
    if (aRank !== bRank) return aRank - bRank

    return String(a.name ?? '').localeCompare(String(b.name ?? ''), 'en', { sensitivity: 'base' })
  })
}

export function filterInventoryMovements(
  movements,
  { search = '', type = 'all', itemId = '' } = {}
) {
  const query = typeof search === 'string' ? search.trim().toLowerCase() : ''

  return (movements ?? []).filter((movement) => {
    if (itemId && movement.item_id !== itemId) return false
    if (type !== 'all' && movement.movement_type !== type) return false

    if (query) {
      const itemName = (movement.inventory_items?.name ?? movement.item_name ?? '').toLowerCase()
      const supplier = (movement.supplier ?? '').toLowerCase()
      const reason = (movement.reason ?? '').toLowerCase()
      const notes = (movement.notes ?? '').toLowerCase()
      if (
        !itemName.includes(query) &&
        !supplier.includes(query) &&
        !reason.includes(query) &&
        !notes.includes(query)
      ) {
        return false
      }
    }

    return true
  })
}

function escapeCsvCell(value) {
  const str = String(value ?? '')
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`
  }
  return str
}

export function buildInventoryCsv(items) {
  const headers = [
    'Name',
    'Category',
    'Status',
    'Current Stock',
    'Unit',
    'Min Stock',
    'Par Stock',
    'Last Unit Cost (PHP)',
    'Default Supplier',
    'Active',
    'Notes',
  ]

  const rows = (items ?? []).map((item) => {
    const status = item?.is_active === false ? 'Archived' : STOCK_STATUS_META[getStockStatus(item)].label
    return [
      item.name ?? '',
      INVENTORY_CATEGORY_MAP[item.category]?.label ?? item.category ?? '',
      status,
      formatNumber(item.current_stock ?? 0),
      item.unit ?? '',
      formatNumber(item.min_stock ?? 0),
      item.par_stock != null ? formatNumber(item.par_stock) : '',
      item.last_unit_cost != null ? Number(item.last_unit_cost).toFixed(4) : '',
      item.default_supplier ?? '',
      item?.is_active === false ? 'No' : 'Yes',
      item.notes ?? '',
    ].map(escapeCsvCell)
  })

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

export function buildMovementsCsv(movements) {
  const headers = [
    'Business Date',
    'Time (Manila)',
    'Item',
    'Movement Type',
    'Quantity Delta',
    'Before',
    'After',
    'Unit',
    'Total Cost (PHP)',
    'Unit Cost (PHP)',
    'Supplier',
    'Reason',
    'Expiry Date',
    'Notes',
  ]

  const rows = (movements ?? []).map((movement) => {
    const itemName = movement.inventory_items?.name ?? movement.item_name ?? ''
    const unit = movement.inventory_items?.unit ?? movement.unit ?? ''
    const bizDate =
      typeof movement.business_date === 'string' && movement.business_date
        ? movement.business_date
        : formatManilaDate(movement.created_at)

    return [
      bizDate,
      formatManilaTime(movement.created_at),
      itemName,
      MOVEMENT_TYPES[movement.movement_type]?.label ?? movement.movement_type ?? '',
      formatSignedQuantity(movement.quantity_delta, ''),
      formatNumber(movement.quantity_before ?? 0),
      formatNumber(movement.quantity_after ?? 0),
      unit,
      movement.total_cost != null ? Number(movement.total_cost).toFixed(2) : '',
      movement.unit_cost != null ? Number(movement.unit_cost).toFixed(4) : '',
      movement.supplier ?? '',
      movement.reason ?? '',
      movement.expiry_date ?? '',
      movement.notes ?? '',
    ].map(escapeCsvCell)
  })

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}

export function isMissingInventorySchemaError(message) {
  if (typeof message !== 'string') return false
  const lower = message.toLowerCase()
  const mentionsInventory =
    lower.includes('inventory_items') ||
    lower.includes('inventory_movements') ||
    lower.includes('save_inventory_item') ||
    lower.includes('record_inventory_movement') ||
    lower.includes('set_inventory_item_active')
  const isMissingCode =
    lower.includes('pgrst205') ||
    lower.includes('pgrst202') ||
    lower.includes('does not exist') ||
    lower.includes('schema cache') ||
    lower.includes('could not find the table') ||
    lower.includes('could not find the function')
  return mentionsInventory && isMissingCode
}
