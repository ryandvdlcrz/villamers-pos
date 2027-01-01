import { formatManilaShortDate, formatManilaTime } from './format.js'
import { fromCentavos, ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL, toCentavos } from './order.js'

export const SALES_RANGES = [
  { id: 'today', label: 'Today', shortLabel: 'Today', comparisonLabel: 'vs yesterday' },
  { id: '7d', label: 'Last 7 Days', shortLabel: '7D', comparisonLabel: 'vs prev 7 days' },
  { id: '30d', label: 'Last 30 Days', shortLabel: '30D', comparisonLabel: 'vs prev 30 days' },
  { id: '12m', label: 'Last 12 Months', shortLabel: '12M', comparisonLabel: 'vs prev 12 months' },
]

export const ORDER_STATUS_LABEL = {
  pending: 'Recorded',
  in_prep: 'In Prep',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const ORDER_STATUS_BADGE = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  in_prep: 'border-sky-200 bg-sky-50 text-sky-800',
  ready: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  cancelled: 'border-red-200 bg-red-50 text-red-700',
}

export const CANCELLABLE_STATUSES = new Set(['pending', 'in_prep', 'ready'])

const MANILA_TIMEZONE = 'Asia/Manila'

const manilaDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MANILA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const manilaHourFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  hour: '2-digit',
  hourCycle: 'h23',
})

const manilaMonthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  month: 'short',
  year: '2-digit',
})

const manilaMonthLongFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  month: 'long',
  year: 'numeric',
})

export function getManilaDateKey(date = new Date()) {
  const parsed = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(parsed.getTime())) return ''
  return manilaDateKeyFormatter.format(parsed)
}

export function getManilaHour(iso) {
  const parsed = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(parsed.getTime())) return 0
  const hour = Number(manilaHourFormatter.format(parsed))
  return Number.isFinite(hour) ? hour % 24 : 0
}

export function addDaysToDateKey(dateKey, deltaDays) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const utc = Date.UTC(year, month - 1, day + deltaDays)
  const d = new Date(utc)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

export function addMonthsToMonthKey(monthKey, deltaMonths) {
  const [year, month] = monthKey.split('-').map(Number)
  const utc = Date.UTC(year, month - 1 + deltaMonths, 1)
  const d = new Date(utc)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function getLastDayOfMonthKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number)
  const d = new Date(Date.UTC(year, month, 0))
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function buildDateRangeKeys(startDateKey, endDateKey) {
  const keys = []
  let cursor = startDateKey
  while (cursor <= endDateKey && keys.length < 400) {
    keys.push(cursor)
    cursor = addDaysToDateKey(cursor, 1)
  }
  return keys
}

function buildMonthRangeKeys(startMonthKey, count) {
  const keys = []
  for (let i = 0; i < count; i += 1) {
    keys.push(addMonthsToMonthKey(startMonthKey, i))
  }
  return keys
}

export function getRangeBounds(range, now = new Date()) {
  const todayKey = getManilaDateKey(now)

  if (range === 'today') {
    const yesterdayKey = addDaysToDateKey(todayKey, -1)
    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
    return {
      range,
      bucketType: 'hour',
      startDateKey: todayKey,
      endDateKey: todayKey,
      prevStartDateKey: yesterdayKey,
      prevEndDateKey: yesterdayKey,
      queryStartDateKey: yesterdayKey,
      currentKeys: hours,
      previousKeys: hours,
    }
  }

  if (range === '7d') {
    const startDateKey = addDaysToDateKey(todayKey, -6)
    const prevStartDateKey = addDaysToDateKey(todayKey, -13)
    const prevEndDateKey = addDaysToDateKey(todayKey, -7)
    return {
      range,
      bucketType: 'day',
      startDateKey,
      endDateKey: todayKey,
      prevStartDateKey,
      prevEndDateKey,
      queryStartDateKey: prevStartDateKey,
      currentKeys: buildDateRangeKeys(startDateKey, todayKey),
      previousKeys: buildDateRangeKeys(prevStartDateKey, prevEndDateKey),
    }
  }

  if (range === '30d') {
    const startDateKey = addDaysToDateKey(todayKey, -29)
    const prevStartDateKey = addDaysToDateKey(todayKey, -59)
    const prevEndDateKey = addDaysToDateKey(todayKey, -30)
    return {
      range,
      bucketType: 'day',
      startDateKey,
      endDateKey: todayKey,
      prevStartDateKey,
      prevEndDateKey,
      queryStartDateKey: prevStartDateKey,
      currentKeys: buildDateRangeKeys(startDateKey, todayKey),
      previousKeys: buildDateRangeKeys(prevStartDateKey, prevEndDateKey),
    }
  }

  // 12m: rolling 12 calendar months ending with current month
  const currentMonthKey = todayKey.slice(0, 7)
  const startMonthKey = addMonthsToMonthKey(currentMonthKey, -11)
  const prevStartMonthKey = addMonthsToMonthKey(currentMonthKey, -23)
  const prevEndMonthKey = addMonthsToMonthKey(currentMonthKey, -12)

  return {
    range: '12m',
    bucketType: 'month',
    startDateKey: `${startMonthKey}-01`,
    endDateKey: todayKey,
    prevStartDateKey: `${prevStartMonthKey}-01`,
    prevEndDateKey: getLastDayOfMonthKey(prevEndMonthKey),
    queryStartDateKey: `${prevStartMonthKey}-01`,
    currentKeys: buildMonthRangeKeys(startMonthKey, 12),
    previousKeys: buildMonthRangeKeys(prevStartMonthKey, 12),
  }
}

export function computeTrend(currentValue, previousValue, { isCents = true } = {}) {
  const diffCents = currentValue - previousValue
  const diff = isCents ? fromCentavos(diffCents) : diffCents
  const direction = diffCents > 0 ? 'up' : diffCents < 0 ? 'down' : 'flat'

  if (previousValue > 0) {
    return {
      diffCents,
      diff,
      direction,
      percentChange: Math.round((diffCents / previousValue) * 1000) / 10,
      hasBaseline: true,
    }
  }

  return {
    diffCents,
    diff,
    direction,
    percentChange: currentValue > 0 ? 100 : 0,
    hasBaseline: false,
  }
}

function formatHourShort(hourStr) {
  const h = Number(hourStr)
  if (h === 0) return '12a'
  if (h < 12) return `${h}a`
  if (h === 12) return '12p'
  return `${h - 12}p`
}

function formatHourFull(hourStr) {
  const h = Number(hourStr)
  const startPeriod = h < 12 ? 'AM' : 'PM'
  const startHour = h % 12 === 0 ? 12 : h % 12
  const nextH = (h + 1) % 24
  const endPeriod = nextH < 12 ? 'AM' : 'PM'
  const endHour = nextH % 12 === 0 ? 12 : nextH % 12
  return `${startHour}:00 ${startPeriod} – ${endHour}:00 ${endPeriod}`
}

function formatMonthLabel(monthKey, long = false) {
  const date = new Date(`${monthKey}-01T00:00:00+08:00`)
  if (Number.isNaN(date.getTime())) return monthKey
  return long ? manilaMonthLongFormatter.format(date) : manilaMonthFormatter.format(date)
}

function getOrderBusinessDate(order) {
  if (order.business_date && /^\d{4}-\d{2}-\d{2}$/.test(order.business_date)) {
    return order.business_date
  }
  return getManilaDateKey(order.created_at)
}

function getBucketKeyForOrder(order, bucketType) {
  if (bucketType === 'hour') {
    return String(getManilaHour(order.created_at)).padStart(2, '0')
  }
  const bDate = getOrderBusinessDate(order)
  if (bucketType === 'month') {
    return bDate.slice(0, 7)
  }
  return bDate
}

function formatBucketLabels(key, bucketType) {
  if (bucketType === 'hour') {
    return {
      label: formatHourShort(key),
      fullLabel: formatHourFull(key),
    }
  }
  if (bucketType === 'month') {
    return {
      label: formatMonthLabel(key, false),
      fullLabel: formatMonthLabel(key, true),
    }
  }
  const short = formatManilaShortDate(key)
  return {
    label: short,
    fullLabel: `${short}, ${key.slice(0, 4)}`,
  }
}

export function buildAllTimeSalesOverview(orders) {
  let totalSalesCents = 0
  let orderCount = 0
  let itemsSold = 0
  let dineInCount = 0
  let takeOutCount = 0
  let cancelledCount = 0
  let cancelledTotalCents = 0
  let firstBusinessDate = ''
  let lastBusinessDate = ''

  const paymentMap = {
    cash: { method: 'cash', totalCents: 0, orderCount: 0 },
    gcash: { method: 'gcash', totalCents: 0, orderCount: 0 },
  }
  const itemMap = new Map()

  for (const order of orders ?? []) {
    const orderCents = toCentavos(order.total_amount)
    if (order.status === 'cancelled') {
      cancelledCount += 1
      cancelledTotalCents += orderCents
      continue
    }

    const bDate = getOrderBusinessDate(order)
    if (bDate) {
      if (!firstBusinessDate || bDate < firstBusinessDate) firstBusinessDate = bDate
      if (!lastBusinessDate || bDate > lastBusinessDate) lastBusinessDate = bDate
    }

    orderCount += 1
    totalSalesCents += orderCents

    if (order.order_type === 'dine_in') dineInCount += 1
    else takeOutCount += 1

    if (paymentMap[order.payment_method]) {
      paymentMap[order.payment_method].totalCents += orderCents
      paymentMap[order.payment_method].orderCount += 1
    }

    for (const item of order.order_items ?? []) {
      const qty = Number(item.quantity) || 0
      const subtotalCents = toCentavos(item.subtotal)
      itemsSold += qty

      const name = item.product_name || 'Item'
      const entry = itemMap.get(name) ?? { name, quantity: 0, revenueCents: 0 }
      entry.quantity += qty
      entry.revenueCents += subtotalCents
      itemMap.set(name, entry)
    }
  }

  const avgOrderCents = orderCount > 0 ? Math.round(totalSalesCents / orderCount) : 0

  const summary = {
    totalSalesCents,
    totalSales: fromCentavos(totalSalesCents),
    orderCount,
    avgOrderCents,
    avgOrder: fromCentavos(avgOrderCents),
    itemsSold,
    dineInCount,
    takeOutCount,
    cancelledCount,
    cancelledTotal: fromCentavos(cancelledTotalCents),
    firstBusinessDate,
    lastBusinessDate,
  }

  const paymentBreakdown = ['cash', 'gcash'].map((method) => {
    const row = paymentMap[method]
    return {
      method,
      totalCents: row.totalCents,
      total: fromCentavos(row.totalCents),
      orderCount: row.orderCount,
      sharePercent: totalSalesCents > 0 ? Math.round((row.totalCents / totalSalesCents) * 1000) / 10 : 0,
    }
  })

  const topItems = [...itemMap.values()]
    .sort((a, b) => b.revenueCents - a.revenueCents || b.quantity - a.quantity)
    .slice(0, 5)
    .map((entry) => ({
      ...entry,
      revenue: fromCentavos(entry.revenueCents),
      sharePercent: totalSalesCents > 0 ? Math.round((entry.revenueCents / totalSalesCents) * 1000) / 10 : 0,
    }))

  return {
    summary,
    paymentBreakdown,
    topItems,
  }
}

export function buildSalesAnalytics(orders, range, now = new Date()) {
  const bounds = getRangeBounds(range, now)
  const currentAllOrders = []
  const previousAllOrders = []

  for (const order of orders ?? []) {
    const bDate = getOrderBusinessDate(order)
    if (bDate >= bounds.startDateKey && bDate <= bounds.endDateKey) {
      currentAllOrders.push(order)
    } else if (bDate >= bounds.prevStartDateKey && bDate <= bounds.prevEndDateKey) {
      previousAllOrders.push(order)
    }
  }

  let totalSalesCents = 0
  let orderCount = 0
  let itemsSold = 0
  let dineInCount = 0
  let takeOutCount = 0
  let cancelledCount = 0
  let cancelledTotalCents = 0

  let prevSalesCents = 0
  let prevOrderCount = 0

  const currentBuckets = new Map()
  const prevBuckets = new Map()
  const paymentMap = {
    cash: { method: 'cash', totalCents: 0, orderCount: 0 },
    gcash: { method: 'gcash', totalCents: 0, orderCount: 0 },
  }
  const itemMap = new Map()

  for (const order of currentAllOrders) {
    const orderCents = toCentavos(order.total_amount)
    if (order.status === 'cancelled') {
      cancelledCount += 1
      cancelledTotalCents += orderCents
      continue
    }

    orderCount += 1
    totalSalesCents += orderCents

    if (order.order_type === 'dine_in') dineInCount += 1
    else takeOutCount += 1

    if (paymentMap[order.payment_method]) {
      paymentMap[order.payment_method].totalCents += orderCents
      paymentMap[order.payment_method].orderCount += 1
    }

    const bKey = getBucketKeyForOrder(order, bounds.bucketType)
    const bucket = currentBuckets.get(bKey) ?? { totalCents: 0, orderCount: 0 }
    bucket.totalCents += orderCents
    bucket.orderCount += 1
    currentBuckets.set(bKey, bucket)

    for (const item of order.order_items ?? []) {
      const qty = Number(item.quantity) || 0
      const subtotalCents = toCentavos(item.subtotal)
      itemsSold += qty

      const name = item.product_name || 'Item'
      const entry = itemMap.get(name) ?? { name, quantity: 0, revenueCents: 0 }
      entry.quantity += qty
      entry.revenueCents += subtotalCents
      itemMap.set(name, entry)
    }
  }

  for (const order of previousAllOrders) {
    if (order.status === 'cancelled') continue
    const orderCents = toCentavos(order.total_amount)
    prevOrderCount += 1
    prevSalesCents += orderCents

    const bKey = getBucketKeyForOrder(order, bounds.bucketType)
    const bucket = prevBuckets.get(bKey) ?? { totalCents: 0, orderCount: 0 }
    bucket.totalCents += orderCents
    bucket.orderCount += 1
    prevBuckets.set(bKey, bucket)
  }

  let activeKeys = bounds.currentKeys
  let activePrevKeys = bounds.previousKeys

  if (bounds.bucketType === 'hour') {
    const currentHour = getManilaHour(now)
    let minHour = Math.min(8, currentHour)
    let maxHour = Math.max(22, currentHour)

    for (const key of currentBuckets.keys()) {
      const h = Number(key)
      if (h < minHour) minHour = h
      if (h > maxHour) maxHour = h
    }
    for (const key of prevBuckets.keys()) {
      const h = Number(key)
      if (h < minHour) minHour = h
      if (h > maxHour) maxHour = h
    }

    activeKeys = bounds.currentKeys.slice(minHour, maxHour + 1)
    activePrevKeys = bounds.previousKeys.slice(minHour, maxHour + 1)
  }

  const series = activeKeys.map((key, index) => {
    const curr = currentBuckets.get(key) ?? { totalCents: 0, orderCount: 0 }
    const prevKey = activePrevKeys[index]
    const prevPeriod = prevBuckets.get(prevKey) ?? { totalCents: 0, orderCount: 0 }
    const { label, fullLabel } = formatBucketLabels(key, bounds.bucketType)

    return {
      key,
      label,
      fullLabel,
      totalCents: curr.totalCents,
      total: fromCentavos(curr.totalCents),
      orderCount: curr.orderCount,
      prevPeriodTotalCents: prevPeriod.totalCents,
      prevPeriodTotal: fromCentavos(prevPeriod.totalCents),
      prevPeriodOrderCount: prevPeriod.orderCount,
      deltaCents: 0,
      delta: 0,
      direction: 'start',
      deltaTrend: null,
    }
  })

  for (let i = 1; i < series.length; i += 1) {
    const prevPoint = series[i - 1]
    const point = series[i]
    const deltaTrend = computeTrend(point.totalCents, prevPoint.totalCents)
    point.deltaCents = deltaTrend.diffCents
    point.delta = deltaTrend.diff
    point.direction = deltaTrend.direction
    point.deltaTrend = deltaTrend
  }

  const avgOrderCents = orderCount > 0 ? Math.round(totalSalesCents / orderCount) : 0
  const prevAvgOrderCents = prevOrderCount > 0 ? Math.round(prevSalesCents / prevOrderCount) : 0

  const summary = {
    totalSalesCents,
    totalSales: fromCentavos(totalSalesCents),
    orderCount,
    avgOrderCents,
    avgOrder: fromCentavos(avgOrderCents),
    itemsSold,
    dineInCount,
    takeOutCount,
    cancelledCount,
    cancelledTotal: fromCentavos(cancelledTotalCents),
    prevTotalSales: fromCentavos(prevSalesCents),
    prevOrderCount,
    salesTrend: computeTrend(totalSalesCents, prevSalesCents),
    ordersTrend: computeTrend(orderCount, prevOrderCount, { isCents: false }),
    avgOrderTrend: computeTrend(avgOrderCents, prevAvgOrderCents),
  }

  const paymentBreakdown = ['cash', 'gcash'].map((method) => {
    const row = paymentMap[method]
    return {
      method,
      totalCents: row.totalCents,
      total: fromCentavos(row.totalCents),
      orderCount: row.orderCount,
      sharePercent: totalSalesCents > 0 ? Math.round((row.totalCents / totalSalesCents) * 1000) / 10 : 0,
    }
  })

  const topItems = [...itemMap.values()]
    .sort((a, b) => b.revenueCents - a.revenueCents || b.quantity - a.quantity)
    .slice(0, 5)
    .map((entry) => ({
      ...entry,
      revenue: fromCentavos(entry.revenueCents),
      sharePercent: totalSalesCents > 0 ? Math.round((entry.revenueCents / totalSalesCents) * 1000) / 10 : 0,
    }))

  return {
    bounds,
    currentAllOrders,
    summary,
    series,
    paymentBreakdown,
    topItems,
  }
}

export function filterSalesHistory(orders, filters = {}) {
  const search = (filters.search ?? '').trim().toLowerCase()
  const paymentMethod = filters.paymentMethod ?? 'all'
  const orderType = filters.orderType ?? 'all'
  const status = filters.status ?? 'all'
  const date = typeof filters.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(filters.date)
    ? filters.date
    : ''

  return (orders ?? []).filter((order) => {
    if (date && getOrderBusinessDate(order) !== date) return false
    if (paymentMethod !== 'all' && order.payment_method !== paymentMethod) return false
    if (orderType !== 'all' && order.order_type !== orderType) return false
    if (status === 'active' && order.status === 'cancelled') return false
    if (status === 'cancelled' && order.status !== 'cancelled') return false

    if (search) {
      const ticketStr = String(order.ticket_number ?? '')
      const matchesTicket = ticketStr.includes(search) || `#${ticketStr}`.includes(search)
      const matchesNotes = (order.notes ?? '').toLowerCase().includes(search)
      const matchesRef = (order.payment_reference ?? '').toLowerCase().includes(search)
      const matchesItem = (order.order_items ?? []).some((item) =>
        (item.product_name ?? '').toLowerCase().includes(search)
      )
      if (!matchesTicket && !matchesNotes && !matchesRef && !matchesItem) return false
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

export function buildSalesCsv(orders) {
  const headers = [
    'Business Date',
    'Time (Manila)',
    'Ticket #',
    'Status',
    'Order Type',
    'Payment Method',
    'Items',
    'Total (PHP)',
    'Notes',
    'Payment Reference',
  ]

  const rows = (orders ?? []).map((order) => {
    const itemsSummary = (order.order_items ?? [])
      .map((item) => {
        const details = [item.variant_name, item.selected_modifier].filter(Boolean).join(' / ')
        return `${item.quantity}x ${item.product_name}${details ? ` (${details})` : ''}`
      })
      .join('; ')

    return [
      getOrderBusinessDate(order),
      formatManilaTime(order.created_at),
      `#${order.ticket_number}`,
      ORDER_STATUS_LABEL[order.status] ?? order.status,
      ORDER_TYPE_LABEL[order.order_type] ?? order.order_type,
      PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method,
      itemsSummary,
      Number(order.total_amount ?? 0).toFixed(2),
      order.notes ?? '',
      order.payment_reference ?? '',
    ].map(escapeCsvCell)
  })

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')
}
