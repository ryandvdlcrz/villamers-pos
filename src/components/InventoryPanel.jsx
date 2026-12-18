import { useEffect, useMemo, useState } from 'react'
import { formatManilaDate, formatManilaShortDate, formatManilaTime, peso } from '../lib/format'
import {
  buildInventoryCsv,
  buildMovementsCsv,
  filterInventoryItems,
  filterInventoryMovements,
  formatExpiryRelativeLabel,
  formatQuantity,
  formatSignedQuantity,
  getExpiringStockAlerts,
  getStockStatus,
  INVENTORY_CATEGORIES,
  INVENTORY_CATEGORY_MAP,
  MOVEMENT_TYPES,
  STOCK_STATUS_META,
  toNumber,
} from '../lib/inventory'
import { getManilaDateKey } from '../lib/sales'

const MOVEMENT_PAGE_SIZE = 20

const STATUS_PILLS = [
  { id: 'all', label: 'All' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'out', label: 'Out' },
  { id: 'low', label: 'Low' },
  { id: 'ok', label: 'OK' },
]

function downloadCsv(csvContent, filename) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function getStockBarPercent(item) {
  const current = toNumber(item.current_stock, 0)
  if (current <= 0) return 0
  const par = item.par_stock != null ? toNumber(item.par_stock, 0) : 0
  const min = toNumber(item.min_stock, 0)
  const target = par > 0 ? par : min > 0 ? min * 2 : current
  if (target <= 0) return 100
  return Math.max(4, Math.min(100, Math.round((current / target) * 100)))
}

export default function InventoryPanel({
  inventory,
  summary,
  onAddItem,
  onEditItem,
  onOpenMovement,
}) {
  const { items, movements, loading, error, missingSchema, reload } = inventory

  const [itemSearch, setItemSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showArchived, setShowArchived] = useState(false)

  const [movementSearch, setMovementSearch] = useState('')
  const [movementTypeFilter, setMovementTypeFilter] = useState('all')
  const [selectedItemId, setSelectedItemId] = useState('')
  const [movementPage, setMovementPage] = useState(1)

  const itemsById = useMemo(
    () => Object.fromEntries((items ?? []).map((item) => [item.id, item])),
    [items]
  )

  const expiringAlerts = useMemo(
    () => getExpiringStockAlerts(items, movements),
    [items, movements]
  )

  const expiringAlertsByItemId = useMemo(
    () => Object.fromEntries(expiringAlerts.map((alert) => [alert.itemId, alert])),
    [expiringAlerts]
  )

  const expiringItemIds = useMemo(
    () => new Set(expiringAlerts.map((alert) => alert.itemId)),
    [expiringAlerts]
  )

  const hasUrgentExpiry = expiringAlerts.some(
    (alert) => alert.severity === 'expired' || alert.severity === 'today'
  )
  const hasExpiredItems = expiringAlerts.some((alert) => alert.severity === 'expired')

  useEffect(() => {
    if (statusFilter === 'expiring' && expiringAlerts.length === 0) {
      setStatusFilter('all')
    }
  }, [statusFilter, expiringAlerts.length])

  const filteredItems = useMemo(() => {
    const result = filterInventoryItems(items, {
      search: itemSearch,
      category: categoryFilter,
      status: statusFilter,
      showArchived,
      expiringItemIds,
    })

    if (statusFilter !== 'expiring') return result

    return [...result].sort((a, b) => {
      const daysA = expiringAlertsByItemId[a.id]?.daysUntilExpiry ?? Number.POSITIVE_INFINITY
      const daysB = expiringAlertsByItemId[b.id]?.daysUntilExpiry ?? Number.POSITIVE_INFINITY
      if (daysA !== daysB) return daysA - daysB
      return String(a.name ?? '').localeCompare(String(b.name ?? ''), 'en', { sensitivity: 'base' })
    })
  }, [
    items,
    itemSearch,
    categoryFilter,
    statusFilter,
    showArchived,
    expiringItemIds,
    expiringAlertsByItemId,
  ])

  const filteredMovements = useMemo(
    () =>
      filterInventoryMovements(movements, {
        search: movementSearch,
        type: movementTypeFilter,
        itemId: selectedItemId,
      }),
    [movements, movementSearch, movementTypeFilter, selectedItemId]
  )

  useEffect(() => {
    setMovementPage(1)
  }, [movementSearch, movementTypeFilter, selectedItemId])

  const totalMovementPages = Math.max(1, Math.ceil(filteredMovements.length / MOVEMENT_PAGE_SIZE))
  const safeMovementPage = Math.min(movementPage, totalMovementPages)
  const pageMovements = useMemo(() => {
    const start = (safeMovementPage - 1) * MOVEMENT_PAGE_SIZE
    return filteredMovements.slice(start, start + MOVEMENT_PAGE_SIZE)
  }, [filteredMovements, safeMovementPage])

  const urgentAlertItems = useMemo(
    () =>
      filterInventoryItems(items, {
        status: 'alerts',
        showArchived: false,
      }).slice(0, 4),
    [items]
  )

  const hasCatalogFilters =
    Boolean(itemSearch.trim()) ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    showArchived

  const selectedFilterItem = selectedItemId ? itemsById[selectedItemId] ?? null : null

  if (missingSchema) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
        <div className="w-full rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-800">
            Database Setup Required
          </span>
          <h2 className="mt-3 text-xl font-extrabold text-stone-900 sm:text-2xl">
            Enable Inventory Tables in Supabase
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            Run <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs font-semibold text-stone-900">supabase/migrations/20260104_inventory.sql</code> in your Supabase SQL Editor to create the inventory catalog, stock movement ledger, and starter pizzeria ingredients.
          </p>
          <button
            type="button"
            onClick={reload}
            className="mt-5 min-h-11 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-500 active:bg-brand-700"
          >
            Check Again
          </button>
        </div>
      </div>
    )
  }

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <p className="text-base font-medium text-stone-600">Loading inventory…</p>
      </div>
    )
  }

  if (error && items.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
        <p role="alert" className="font-medium text-red-700">
          Could not load inventory: {error}
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-4 min-h-11 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-3 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5 lg:min-h-0 lg:pb-3.5">
      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          Could not refresh inventory: {error}
        </div>
      )}

      {/* Row 1: 4 Compact KPI Cards */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Active Items
          </p>
          <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
            {summary.activeCount.toLocaleString('en-PH')}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 tabular-nums sm:text-xs">
            {summary.estimatedStockValue > 0
              ? `Est. stock value ${peso(summary.estimatedStockValue)}`
              : summary.archivedCount > 0
                ? `${summary.archivedCount} archived`
                : `${summary.okCount} healthy`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'low' ? 'all' : 'low'))}
          className={`cursor-pointer rounded-2xl border p-3 text-left shadow-xs transition-colors sm:p-3.5 ${
            statusFilter === 'low'
              ? 'border-amber-400 bg-amber-50/70'
              : summary.lowCount > 0
                ? 'border-amber-200 bg-white hover:bg-amber-50/40'
                : 'border-stone-200/90 bg-white hover:bg-stone-50'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Low Stock
          </p>
          <p
            className={`mt-1 text-xl font-extrabold tabular-nums sm:text-2xl ${
              summary.lowCount > 0 ? 'text-amber-700' : 'text-stone-900'
            }`}
          >
            {summary.lowCount.toLocaleString('en-PH')}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 sm:text-xs">
            {statusFilter === 'low' ? 'Showing low stock · tap to clear' : 'At or below min level'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'out' ? 'all' : 'out'))}
          className={`cursor-pointer rounded-2xl border p-3 text-left shadow-xs transition-colors sm:p-3.5 ${
            statusFilter === 'out'
              ? 'border-red-400 bg-red-50/70'
              : summary.outCount > 0
                ? 'border-red-200 bg-white hover:bg-red-50/40'
                : 'border-stone-200/90 bg-white hover:bg-stone-50'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Out of Stock
          </p>
          <p
            className={`mt-1 text-xl font-extrabold tabular-nums sm:text-2xl ${
              summary.outCount > 0 ? 'text-red-700' : 'text-stone-900'
            }`}
          >
            {summary.outCount.toLocaleString('en-PH')}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 sm:text-xs">
            {statusFilter === 'out' ? 'Showing out of stock · tap to clear' : 'Needs immediate restock'}
          </p>
        </button>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            30-Day Restock Spend
          </p>
          <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
            {peso(summary.restockSpend30d)}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 tabular-nums sm:text-xs">
            {summary.wasteCount30d} waste {summary.wasteCount30d === 1 ? 'log' : 'logs'} in last 30d
          </p>
        </div>
      </div>

      {/* Urgent Low / Out-of-Stock Alert Strip */}
      {summary.alertCount > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/85 px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
              Restock Alerts ({summary.alertCount}):
            </span>
            {urgentAlertItems.map((alertItem) => {
              const isOut = getStockStatus(alertItem) === 'out'
              return (
                <button
                  key={alertItem.id}
                  type="button"
                  onClick={() => onOpenMovement('stock_in', alertItem.id)}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                    isOut
                      ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                      : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100/70'
                  }`}
                >
                  <span>Restock {alertItem.name}</span>
                  <span className="text-[11px] font-semibold opacity-80 tabular-nums">
                    ({formatQuantity(alertItem.current_stock, alertItem.unit)})
                  </span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'alerts' ? 'all' : 'alerts'))}
            className="min-h-8 shrink-0 cursor-pointer rounded-xl border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100/70"
          >
            {statusFilter === 'alerts' ? 'Show all items' : 'Show alerts only'}
          </button>
        </div>
      )}

      {/* Expiring-Soon Alert Strip (Perishable Kitchen Stock) */}
      {expiringAlerts.length > 0 && (
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 sm:px-4 ${
            hasUrgentExpiry
              ? 'border-red-200 bg-red-50/85'
              : 'border-orange-200 bg-orange-50/85'
          }`}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              className={`text-xs font-extrabold uppercase tracking-wider ${
                hasUrgentExpiry ? 'text-red-900' : 'text-orange-900'
              }`}
            >
              {hasExpiredItems ? 'Expiry Alerts' : 'Expiring Soon'} ({expiringAlerts.length}):
            </span>
            {expiringAlerts.slice(0, 5).map((alert) => {
              const isSelected = selectedItemId === alert.itemId
              const isUrgent = alert.severity !== 'soon'
              return (
                <button
                  key={alert.itemId}
                  type="button"
                  onClick={() =>
                    setSelectedItemId((prev) => (prev === alert.itemId ? '' : alert.itemId))
                  }
                  title={`Expires ${formatManilaDate(alert.expiryDate)} · Est. ${formatQuantity(alert.estimatedQuantity, alert.item.unit)} remaining · Click to filter movement history`}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                    isUrgent
                      ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                      : 'border-orange-300 bg-white text-orange-900 hover:bg-orange-100/70'
                  } ${
                    isSelected
                      ? isUrgent
                        ? 'ring-2 ring-red-400/60'
                        : 'ring-2 ring-orange-400/60'
                      : ''
                  }`}
                >
                  <span>{alert.item.name}</span>
                  <span className="text-[11px] font-semibold opacity-80 tabular-nums">
                    ({formatExpiryRelativeLabel(alert.daysUntilExpiry)} ·{' '}
                    {formatManilaShortDate(alert.expiryDate)})
                  </span>
                </button>
              )
            })}
            {expiringAlerts.length > 5 && (
              <span
                className={`text-xs font-semibold tabular-nums ${
                  hasUrgentExpiry ? 'text-red-800' : 'text-orange-800'
                }`}
              >
                +{expiringAlerts.length - 5} more
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'expiring' ? 'all' : 'expiring'))}
            className={`min-h-8 shrink-0 cursor-pointer rounded-xl border bg-white px-3 py-1 text-xs font-bold ${
              hasUrgentExpiry
                ? 'border-red-300 text-red-800 hover:bg-red-100/70'
                : 'border-orange-300 text-orange-900 hover:bg-orange-100/70'
            }`}
          >
            {statusFilter === 'expiring' ? 'Show all items' : 'Show expiring only'}
          </button>
        </div>
      )}

      {/* Row 2: 12-Column Split (Catalog + Movement History) */}
      <div className="grid grid-cols-1 gap-3 sm:gap-3.5 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
        {/* Left 7 columns: Stock Catalog */}
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs lg:col-span-7">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 px-3.5 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="text-base font-bold text-stone-900">Stock Catalog</h2>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold text-stone-700 tabular-nums">
                {filteredItems.length}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {hasCatalogFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setItemSearch('')
                    setCategoryFilter('all')
                    setStatusFilter('all')
                    setShowArchived(false)
                  }}
                  className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                disabled={filteredItems.length === 0}
                onClick={() =>
                  downloadCsv(
                    buildInventoryCsv(filteredItems),
                    `villamers-inventory-${getManilaDateKey()}.csv`
                  )
                }
                className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={onAddItem}
                className="min-h-9 cursor-pointer rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-500 active:bg-brand-700"
              >
                + Add Item
              </button>
            </div>
          </div>

          <div className="shrink-0 space-y-2 border-b border-stone-200/80 bg-stone-50/70 px-3.5 py-2.5 sm:px-4">
            <div className="flex flex-col gap-1.5 sm:flex-row">
              <div className="min-w-0 flex-1">
                <label htmlFor="inv-catalog-search" className="sr-only">
                  Search ingredients or supplies
                </label>
                <input
                  id="inv-catalog-search"
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Search ingredient, supplier, or note…"
                  className="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400"
                />
              </div>

              <div className="shrink-0">
                <label htmlFor="inv-category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="inv-category-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-10 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 sm:w-auto"
                >
                  <option value="all">All Categories</option>
                  {INVENTORY_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(expiringAlerts.length > 0 || statusFilter === 'expiring'
                  ? [
                      ...STATUS_PILLS,
                      { id: 'expiring', label: `Expiring (${expiringAlerts.length})` },
                    ]
                  : STATUS_PILLS
                ).map((pill) => {
                  const active = statusFilter === pill.id
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={`min-h-8 cursor-pointer rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {pill.label}
                    </button>
                  )
                })}
              </div>

              <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-xs font-semibold text-stone-600">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-brand-600"
                />
                <span>Show archived</span>
              </label>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="flex min-h-48 flex-1 flex-col items-center justify-center px-4 py-8 text-center">
              <p className="text-sm font-semibold text-stone-700">
                {items.length === 0
                  ? 'No inventory items added yet.'
                  : 'No inventory items match the current filters.'}
              </p>
              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={onAddItem}
                  className="mt-3 min-h-9 cursor-pointer rounded-xl bg-brand-600 px-4 text-xs font-bold text-white hover:bg-brand-500"
                >
                  + Add First Item
                </button>
              ) : hasCatalogFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setItemSearch('')
                    setCategoryFilter('all')
                    setStatusFilter('all')
                    setShowArchived(false)
                  }}
                  className="mt-3 min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="max-h-[520px] flex-1 divide-y divide-stone-100 overflow-y-auto lg:max-h-none lg:min-h-0">
              {filteredItems.map((item) => {
                const isArchived = item.is_active === false
                const status = getStockStatus(item)
                const statusMeta = STOCK_STATUS_META[status]
                const catMeta = INVENTORY_CATEGORY_MAP[item.category] ?? INVENTORY_CATEGORY_MAP.other
                const barPct = getStockBarPercent(item)
                const isSelectedForHistory = selectedItemId === item.id
                const expiringAlert = !isArchived ? expiringAlertsByItemId[item.id] ?? null : null

                return (
                  <li
                    key={item.id}
                    className={`px-3.5 py-3 transition-colors sm:px-4 ${
                      isSelectedForHistory ? 'bg-brand-50/40' : 'hover:bg-stone-50/80'
                    } ${isArchived ? 'opacity-70' : ''}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedItemId((prev) => (prev === item.id ? '' : item.id))
                            }
                            title={
                              isSelectedForHistory
                                ? 'Clear history filter'
                                : 'Filter movement history to this item'
                            }
                            className="cursor-pointer truncate text-left text-sm font-extrabold text-stone-900 hover:text-brand-700 hover:underline"
                          >
                            {item.name}
                          </button>

                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${catMeta.badge}`}
                          >
                            {catMeta.label}
                          </span>

                          {isArchived ? (
                            <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-600">
                              Archived
                            </span>
                          ) : (
                            <>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusMeta.badge}`}
                              >
                                {statusMeta.label}
                              </span>
                              {expiringAlert && (
                                <span
                                  title={`Earliest active batch expires ${formatManilaDate(expiringAlert.expiryDate)}`}
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                    expiringAlert.severity === 'soon'
                                      ? 'border-orange-200 bg-orange-50 text-orange-800'
                                      : 'border-red-200 bg-red-50 text-red-700'
                                  }`}
                                >
                                  {formatExpiryRelativeLabel(expiringAlert.daysUntilExpiry)}
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-500 tabular-nums">
                          <span>Min: {formatQuantity(item.min_stock, item.unit)}</span>
                          {item.par_stock != null && (
                            <>
                              <span>·</span>
                              <span>Par: {formatQuantity(item.par_stock, item.unit)}</span>
                            </>
                          )}
                          {item.last_unit_cost != null && (
                            <>
                              <span>·</span>
                              <span>
                                Last cost: {peso(item.last_unit_cost)}/{item.unit}
                              </span>
                            </>
                          )}
                          {item.default_supplier && (
                            <>
                              <span>·</span>
                              <span className="truncate">{item.default_supplier}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-base font-extrabold text-stone-900 tabular-nums">
                          {formatQuantity(item.current_stock, item.unit)}
                        </p>
                      </div>
                    </div>

                    {!isArchived && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${statusMeta.bar}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedItemId((prev) => (prev === item.id ? '' : item.id))
                        }
                        className={`cursor-pointer text-[11px] font-semibold ${
                          isSelectedForHistory
                            ? 'text-brand-700 underline'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        {isSelectedForHistory ? 'Filtering history ✓' : 'View history'}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isArchived && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenMovement('stock_in', item.id)}
                              className="min-h-8 cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              + In
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenMovement('waste', item.id)}
                              className="min-h-8 cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                            >
                              - Waste
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenMovement('adjustment', item.id)}
                              className="min-h-8 cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-50"
                            >
                              Adjust
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="min-h-8 cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-50"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Right 5 columns: Immutable Movement History */}
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs lg:col-span-5">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200/80 px-3.5 py-3 sm:px-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-stone-900">Movement History</h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold text-stone-700 tabular-nums">
                  {filteredMovements.length}
                </span>
              </div>
              {selectedFilterItem && (
                <div className="mt-1 flex items-center gap-1.5 text-xs">
                  <span className="truncate rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 font-bold text-brand-800">
                    {selectedFilterItem.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItemId('')}
                    className="cursor-pointer font-semibold text-stone-500 hover:text-stone-800"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={filteredMovements.length === 0}
              onClick={() =>
                downloadCsv(
                  buildMovementsCsv(filteredMovements),
                  `villamers-stock-movements-${getManilaDateKey()}.csv`
                )
              }
              className="min-h-9 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Export CSV
            </button>
          </div>

          <div className="shrink-0 space-y-2 border-b border-stone-200/80 bg-stone-50/70 px-3.5 py-2.5 sm:px-4">
            <div className="flex flex-col gap-1.5 sm:flex-row">
              <div className="min-w-0 flex-1">
                <label htmlFor="inv-movement-search" className="sr-only">
                  Search movement history
                </label>
                <input
                  id="inv-movement-search"
                  type="search"
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  placeholder="Search item, supplier, reason, or note…"
                  className="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400"
                />
              </div>

              <div className="shrink-0">
                <label htmlFor="inv-movement-type" className="sr-only">
                  Filter by movement type
                </label>
                <select
                  id="inv-movement-type"
                  value={movementTypeFilter}
                  onChange={(e) => setMovementTypeFilter(e.target.value)}
                  className="min-h-10 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 sm:w-auto"
                >
                  <option value="all">All Types</option>
                  {Object.values(MOVEMENT_TYPES).map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="flex min-h-44 flex-1 flex-col items-center justify-center px-4 py-8 text-center">
              <p className="text-sm font-semibold text-stone-700">
                {movements.length === 0
                  ? 'No stock movements recorded yet.'
                  : 'No movements match the current filters.'}
              </p>
              {(movementSearch || movementTypeFilter !== 'all' || selectedItemId) && (
                <button
                  type="button"
                  onClick={() => {
                    setMovementSearch('')
                    setMovementTypeFilter('all')
                    setSelectedItemId('')
                  }}
                  className="mt-3 min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <ul className="max-h-[420px] flex-1 divide-y divide-stone-100 overflow-y-auto lg:max-h-none lg:min-h-0">
              {pageMovements.map((mov) => {
                const itemName =
                  mov.inventory_items?.name ?? itemsById[mov.item_id]?.name ?? 'Unknown Item'
                const unit = mov.inventory_items?.unit ?? itemsById[mov.item_id]?.unit ?? ''
                const typeMeta = MOVEMENT_TYPES[mov.movement_type] ?? {
                  label: mov.movement_type,
                  badge: 'border-stone-200 bg-stone-100 text-stone-700',
                }
                const delta = toNumber(mov.quantity_delta, 0)
                const activeExpiringAlert = expiringAlertsByItemId[mov.item_id] ?? null
                const isActiveExpiringMovement =
                  mov.movement_type === 'stock_in' &&
                  Boolean(mov.expiry_date) &&
                  activeExpiringAlert?.expiryDate === mov.expiry_date

                return (
                  <li key={mov.id} className="px-3.5 py-2.5 sm:px-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-stone-900">
                            {itemName}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${typeMeta.badge}`}
                          >
                            {typeMeta.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-stone-500 tabular-nums">
                          {formatManilaDate(mov.business_date || mov.created_at)} ·{' '}
                          {formatManilaTime(mov.created_at)}
                        </p>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p
                          className={`text-sm font-extrabold ${
                            delta > 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {formatSignedQuantity(delta, unit)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {formatQuantity(mov.quantity_before, unit)} →{' '}
                          {formatQuantity(mov.quantity_after, unit)}
                        </p>
                      </div>
                    </div>

                    {(mov.total_cost != null ||
                      mov.supplier ||
                      mov.expiry_date ||
                      mov.reason ||
                      mov.notes) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-600">
                        {mov.total_cost != null && (
                          <span className="font-semibold text-stone-800 tabular-nums">
                            {peso(mov.total_cost)}
                          </span>
                        )}
                        {mov.supplier && <span>Supplier: {mov.supplier}</span>}
                        {mov.reason && <span>Reason: {mov.reason}</span>}
                        {mov.expiry_date && (
                          <span
                            className={`tabular-nums ${
                              isActiveExpiringMovement
                                ? activeExpiringAlert.severity === 'soon'
                                  ? 'font-bold text-orange-700'
                                  : 'font-bold text-red-700'
                                : ''
                            }`}
                          >
                            Exp: {formatManilaDate(mov.expiry_date)}
                          </span>
                        )}
                        {mov.notes && <span className="text-stone-500">· {mov.notes}</span>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {totalMovementPages > 1 && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-stone-200/80 bg-stone-50/50 px-3.5 py-2.5 sm:px-4">
              <span className="text-xs font-medium text-stone-600 tabular-nums">
                Page {safeMovementPage} of {totalMovementPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeMovementPage <= 1}
                  onClick={() => setMovementPage((p) => Math.max(1, p - 1))}
                  className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safeMovementPage >= totalMovementPages}
                  onClick={() => setMovementPage((p) => Math.min(totalMovementPages, p + 1))}
                  className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
