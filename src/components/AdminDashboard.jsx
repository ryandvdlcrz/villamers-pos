import { useEffect, useMemo, useState } from 'react'
import { formatManilaTime, peso } from '../lib/format'
import { computeInventorySummary } from '../lib/inventory'
import { computeMenuSummary } from '../lib/menu'
import { PAYMENT_METHOD_LABEL } from '../lib/order'
import { buildSalesAnalytics, SALES_RANGES } from '../lib/sales'
import { useInventory } from '../hooks/useInventory'
import { useMenuManager } from '../hooks/useMenuManager'
import { useSalesHistory, useDaySalesHistory } from '../hooks/useSalesHistory'
import CashierPinModal from './CashierPinModal'
import InventoryItemModal from './InventoryItemModal'
import InventoryPanel from './InventoryPanel'
import MenuItemModal from './MenuItemModal'
import MenuManagerPanel from './MenuManagerPanel'
import SalesTrendChart from './SalesTrendChart'
import SalesHistoryList from './SalesHistoryList'
import SaleDetailModal from './SaleDetailModal'
import StockMovementModal from './StockMovementModal'

function getAdminSectionFromLocation() {
  if (typeof window === 'undefined') return 'sales'
  const pathname = window.location.pathname
  if (pathname.startsWith('/admin/menu')) return 'menu'
  if (pathname.startsWith('/admin/inventory')) return 'inventory'
  return 'sales'
}

function TrendPill({ trend, comparisonLabel, isCurrency = false }) {
  const { direction, percentChange, diff, hasBaseline } = trend

  if (direction === 'up') {
    const deltaText = isCurrency ? `+${peso(Math.abs(diff))}` : `+${Math.abs(diff)}`
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums sm:text-xs">
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
          ▲ {hasBaseline ? `+${percentChange}%` : 'New'}
        </span>
        <span className="text-emerald-700">{deltaText}</span>
        <span className="font-medium text-stone-400">{comparisonLabel}</span>
      </div>
    )
  }

  if (direction === 'down') {
    const deltaText = isCurrency ? `-${peso(Math.abs(diff))}` : `-${Math.abs(diff)}`
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums sm:text-xs">
        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">
          ▼ {percentChange}%
        </span>
        <span className="text-red-700">{deltaText}</span>
        <span className="font-medium text-stone-400">{comparisonLabel}</span>
      </div>
    )
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-stone-500 tabular-nums sm:text-xs">
      <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 font-bold text-stone-600">
        — 0%
      </span>
      <span>{comparisonLabel}</span>
    </div>
  )
}

export default function AdminDashboard() {
  const [section, setSection] = useState(() => getAdminSectionFromLocation())
  const [range, setRange] = useState('7d')
  const [historyDate, setHistoryDate] = useState('')
  const [selectedOrderId, setSelectedOrderId] = useState(null)

  const [itemModalState, setItemModalState] = useState({ open: false, item: null })
  const [movementModalState, setMovementModalState] = useState({
    open: false,
    mode: 'stock_in',
    itemId: '',
  })
  const [menuModalState, setMenuModalState] = useState({ open: false, product: null })
  const [pinModalOpen, setPinModalOpen] = useState(false)

  const { orders, loading, refreshing, error, lastUpdated, reload, cancelOrder } =
    useSalesHistory(range)
  const dayHistory = useDaySalesHistory(historyDate)
  const inventory = useInventory()
  const menuAdmin = useMenuManager()

  useEffect(() => {
    const onPopState = () => setSection(getAdminSectionFromLocation())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function switchSection(nextSection) {
    setSection(nextSection)
    const targetPath =
      nextSection === 'menu'
        ? '/admin/menu'
        : nextSection === 'inventory'
          ? '/admin/inventory'
          : '/admin'
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }

  const inventorySummary = useMemo(
    () => computeInventorySummary(inventory.items, inventory.movements),
    [inventory.items, inventory.movements]
  )

  const menuSummary = useMemo(
    () => computeMenuSummary(menuAdmin.products),
    [menuAdmin.products]
  )

  const rangeMeta = SALES_RANGES.find((r) => r.id === range) ?? SALES_RANGES[1]

  const analytics = useMemo(() => buildSalesAnalytics(orders, range), [orders, range])
  const { currentAllOrders, summary, series, paymentBreakdown, topItems } = analytics

  const historyOrders = historyDate ? dayHistory.orders : currentAllOrders

  const selectedOrder = useMemo(
    () =>
      historyOrders.find((o) => o.id === selectedOrderId) ??
      currentAllOrders.find((o) => o.id === selectedOrderId) ??
      null,
    [historyOrders, currentAllOrders, selectedOrderId]
  )

  function handleRefresh() {
    if (section === 'menu') {
      menuAdmin.reload()
      return
    }
    if (section === 'inventory') {
      inventory.reload()
      return
    }
    reload()
    if (historyDate) dayHistory.reload()
  }

  async function handleCancelOrder(orderId) {
    const result = await cancelOrder(orderId)
    if (!result?.error && historyDate) {
      await dayHistory.reload()
    }
    return result
  }

  const visibleTopItems = topItems.slice(0, 4)
  const maxTopRevenue = visibleTopItems.length > 0 ? visibleTopItems[0].revenueCents : 0
  const isBusyRefreshing =
    section === 'menu'
      ? menuAdmin.loading || menuAdmin.refreshing
      : section === 'inventory'
        ? inventory.loading || inventory.refreshing
        : loading || refreshing
  const activeLastUpdated =
    section === 'menu'
      ? menuAdmin.lastUpdated
      : section === 'inventory'
        ? inventory.lastUpdated
        : lastUpdated

  return (
    <div
      className={`flex h-full min-h-0 flex-col overflow-y-auto ${
        section === 'sales' ? 'bento:overflow-hidden' : 'lg:overflow-hidden'
      }`}
    >
      {/* Compact dashboard header bar with Sales / Inventory switcher */}
      <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-stone-200/80 bg-canvas/95 px-3 py-2.5 backdrop-blur-sm sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Admin sections"
            className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'sales'}
              onClick={() => switchSection('sales')}
              className={`min-h-9 cursor-pointer rounded-lg px-3 py-1 text-xs font-extrabold transition-colors sm:text-sm ${
                section === 'sales'
                  ? 'bg-ink text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              Sales
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'menu'}
              onClick={() => switchSection('menu')}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold transition-colors sm:text-sm ${
                section === 'menu'
                  ? 'bg-ink text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <span>Menu</span>
              {menuSummary.soldOutCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                  {menuSummary.soldOutCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'inventory'}
              onClick={() => switchSection('inventory')}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold transition-colors sm:text-sm ${
                section === 'inventory'
                  ? 'bg-ink text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <span>Inventory</span>
              {!inventory.missingSchema && inventorySummary.alertCount > 0 && (
                <span
                  className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    inventorySummary.outCount > 0
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-400 text-stone-950'
                  }`}
                >
                  {inventorySummary.alertCount}
                </span>
              )}
            </button>
          </div>

          <h1 className="hidden truncate text-base font-extrabold text-stone-900 sm:block sm:text-lg">
            {section === 'menu'
              ? 'Menu & Sold-Out Manager'
              : section === 'inventory'
                ? 'Inventory Management'
                : 'Sales Overview'}
          </h1>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Live</span>
            {activeLastUpdated && (
              <span className="hidden text-emerald-700/80 tabular-nums sm:inline">
                · {formatManilaTime(activeLastUpdated)}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {section === 'menu' ? (
            <button
              type="button"
              onClick={() => setMenuModalState({ open: true, product: null })}
              className="min-h-10 cursor-pointer rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-brand-500 active:bg-brand-700 sm:text-sm"
            >
              + Add Menu Item
            </button>
          ) : section === 'inventory' ? (
            !inventory.missingSchema && (
              <>
                <button
                  type="button"
                  disabled={inventory.items.every((item) => item.is_active === false)}
                  onClick={() =>
                    setMovementModalState({ open: true, mode: 'stock_in', itemId: '' })
                  }
                  className="min-h-10 cursor-pointer rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-brand-500 active:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  + Stock In
                </button>
                <button
                  type="button"
                  disabled={inventory.items.every((item) => item.is_active === false)}
                  onClick={() =>
                    setMovementModalState({ open: true, mode: 'waste', itemId: '' })
                  }
                  className="min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 shadow-xs hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  Log Waste
                </button>
                <button
                  type="button"
                  onClick={() => setItemModalState({ open: true, item: null })}
                  className="hidden min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 shadow-xs hover:bg-stone-50 sm:inline-flex sm:items-center sm:text-sm"
                >
                  + Add Item
                </button>
              </>
            )
          ) : (
            <>
              <label htmlFor="sales-range-select" className="sr-only">
                Sales period
              </label>
              <select
                id="sales-range-select"
                value={range}
                onChange={(e) => setRange(e.target.value)}
                className="min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-bold text-stone-900 shadow-xs hover:border-stone-400"
              >
                {SALES_RANGES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={() => setPinModalOpen(true)}
            aria-label="Cashier PIN settings"
            title="Cashier PIN settings"
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-xs hover:bg-stone-50 active:bg-stone-100 sm:text-sm"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4 shrink-0"
            >
              <path
                fillRule="evenodd"
                d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z"
                clipRule="evenodd"
              />
            </svg>
            <span className="hidden sm:inline">Cashier PIN</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isBusyRefreshing}
            aria-label={
              isBusyRefreshing
                ? `Refreshing ${section}`
                : `Refresh ${section}`
            }
            title={`Refresh ${section}`}
            className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-xs hover:bg-stone-50 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={`h-4 w-4 shrink-0 ${isBusyRefreshing ? 'animate-spin' : ''}`}
            >
              <path
                fillRule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
                clipRule="evenodd"
              />
            </svg>
            <span className="hidden sm:inline">
              {isBusyRefreshing ? 'Refreshing…' : 'Refresh'}
            </span>
          </button>
        </div>
      </div>

      {section === 'menu' ? (
        <MenuManagerPanel
          menu={menuAdmin}
          summary={menuSummary}
          onAddProduct={() => setMenuModalState({ open: true, product: null })}
          onEditProduct={(product) => setMenuModalState({ open: true, product })}
        />
      ) : section === 'inventory' ? (
        <InventoryPanel
          inventory={inventory}
          summary={inventorySummary}
          onAddItem={() => setItemModalState({ open: true, item: null })}
          onEditItem={(item) => setItemModalState({ open: true, item })}
          onOpenMovement={(mode, itemId = '') =>
            setMovementModalState({ open: true, mode, itemId })
          }
        />
      ) : (
        /* Main one-page sales bento dashboard body */
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-3 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5 bento:min-h-0 bento:pb-3.5">
        {loading && orders.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <p className="text-base font-medium text-stone-600">Loading sales history…</p>
          </div>
        ) : error && orders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <p role="alert" className="font-medium text-red-700">
              Could not load sales history: {error}
            </p>
            <button
              type="button"
              onClick={reload}
              className="mt-4 min-h-11 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
              >
                Could not refresh sales: {error}
              </div>
            )}

            {/* Row 1: 4 Compact KPI Cards */}
            <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
              <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Total Sales
                </p>
                <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
                  {peso(summary.totalSales)}
                </p>
                <TrendPill
                  trend={summary.salesTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                  isCurrency
                />
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Orders
                </p>
                <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
                  {summary.orderCount.toLocaleString('en-PH')}
                </p>
                <TrendPill
                  trend={summary.ordersTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                />
                {summary.cancelledCount > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-stone-500 tabular-nums">
                    {summary.cancelledCount} cancelled ({peso(summary.cancelledTotal)})
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Avg. Order
                </p>
                <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
                  {peso(summary.avgOrder)}
                </p>
                <TrendPill
                  trend={summary.avgOrderTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                  isCurrency
                />
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Items Sold
                </p>
                <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
                  {summary.itemsSold.toLocaleString('en-PH')}
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-stone-500 tabular-nums sm:text-xs">
                  {summary.takeOutCount} Take Out · {summary.dineInCount} Dine In
                </p>
              </div>
            </div>

            {/* Row 2: 12-Column Bento Main Area */}
            <div className="grid grid-cols-1 gap-3 sm:gap-3.5 lg:grid-cols-12 bento:min-h-0 bento:flex-1">
              {/* Left 7 columns: Trend Graph + Payment/Top Items */}
              <div className="flex flex-col gap-3 sm:gap-3.5 lg:col-span-7 bento:min-h-0">
                <div className="bento:min-h-0 bento:flex-1">
                  <SalesTrendChart
                    series={series}
                    summary={summary}
                    range={range}
                    comparisonLabel={rangeMeta.comparisonLabel}
                  />
                </div>

                <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5">
                  <section className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="text-sm font-bold text-stone-900 sm:text-base">
                        Payment Methods
                      </h2>
                      <span className="text-[11px] text-stone-500">{rangeMeta.label}</span>
                    </div>

                    <div className="mt-2.5 space-y-2.5">
                      {paymentBreakdown.map((row) => (
                        <div key={row.method}>
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="font-semibold text-stone-900">
                              {PAYMENT_METHOD_LABEL[row.method] ?? row.method}
                              <span className="ml-1.5 font-medium text-stone-500 tabular-nums">
                                ({row.orderCount})
                              </span>
                            </span>
                            <span className="font-bold text-stone-900 tabular-nums">
                              {peso(row.total)}{' '}
                              <span className="font-medium text-stone-500">
                                · {row.sharePercent}%
                              </span>
                            </span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                            <div
                              className="h-full rounded-full bg-brand-600 transition-all duration-300"
                              style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="text-sm font-bold text-stone-900 sm:text-base">
                        Top Selling Items
                      </h2>
                      <span className="text-[11px] text-stone-500">By revenue</span>
                    </div>

                    {visibleTopItems.length === 0 ? (
                      <div className="mt-3 flex h-24 items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/60 text-xs font-medium text-stone-500">
                        No item sales recorded yet
                      </div>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {visibleTopItems.map((item, idx) => {
                          const widthPct =
                            maxTopRevenue > 0
                              ? Math.round((item.revenueCents / maxTopRevenue) * 100)
                              : 0
                          return (
                            <div key={item.name}>
                              <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="min-w-0 truncate font-semibold text-stone-900">
                                  <span className="mr-1 font-bold text-stone-400 tabular-nums">
                                    #{idx + 1}
                                  </span>
                                  {item.name}
                                </span>
                                <span className="shrink-0 font-bold text-stone-900 tabular-nums">
                                  {item.quantity}× · {peso(item.revenue)}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                                <div
                                  className="h-full rounded-full bg-ink transition-all duration-300"
                                  style={{ width: `${Math.max(4, widthPct)}%` }}
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </div>

              {/* Right 5 columns: Scrollable Sales History */}
              <div className="lg:col-span-5 bento:min-h-0">
                <SalesHistoryList
                  orders={historyOrders}
                  range={range}
                  rangeLabel={rangeMeta.label}
                  selectedDate={historyDate}
                  onSelectDate={setHistoryDate}
                  loading={historyDate ? dayHistory.loading : false}
                  error={historyDate ? dayHistory.error : null}
                  onRetry={dayHistory.reload}
                  onSelectOrder={(order) => setSelectedOrderId(order.id)}
                />
              </div>
            </div>
          </>
        )}
        </div>
      )}

      <SaleDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrderId(null)}
        onCancelOrder={handleCancelOrder}
      />

      <InventoryItemModal
        open={itemModalState.open}
        item={itemModalState.item}
        onClose={() => setItemModalState({ open: false, item: null })}
        onSave={inventory.saveItem}
        onSetActive={inventory.setItemActive}
      />

      <StockMovementModal
        open={movementModalState.open}
        initialMode={movementModalState.mode}
        initialItemId={movementModalState.itemId}
        items={inventory.items}
        onClose={() => setMovementModalState({ open: false, mode: 'stock_in', itemId: '' })}
        onSubmit={inventory.recordMovement}
      />

      <MenuItemModal
        open={menuModalState.open}
        product={menuModalState.product}
        onClose={() => setMenuModalState({ open: false, product: null })}
        onSave={menuAdmin.saveProduct}
        onDelete={menuAdmin.deleteProduct}
      />

      <CashierPinModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  )
}
