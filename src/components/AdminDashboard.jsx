import { useMemo, useState } from 'react'
import { formatManilaTime, peso } from '../lib/format'
import { PAYMENT_METHOD_LABEL } from '../lib/order'
import { buildSalesAnalytics, SALES_RANGES } from '../lib/sales'
import { useSalesHistory } from '../hooks/useSalesHistory'
import SalesTrendChart from './SalesTrendChart'
import SalesHistoryList from './SalesHistoryList'
import SaleDetailModal from './SaleDetailModal'

function TrendPill({ trend, comparisonLabel, isCurrency = false }) {
  const { direction, percentChange, diff, hasBaseline } = trend

  if (direction === 'up') {
    const deltaText = isCurrency ? `+${peso(Math.abs(diff))}` : `+${Math.abs(diff)}`
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums">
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
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums">
        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">
          ▼ {percentChange}%
        </span>
        <span className="text-red-700">{deltaText}</span>
        <span className="font-medium text-stone-400">{comparisonLabel}</span>
      </div>
    )
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500 tabular-nums">
      <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 font-bold text-stone-600">
        — 0%
      </span>
      <span>{comparisonLabel}</span>
    </div>
  )
}

export default function AdminDashboard() {
  const [range, setRange] = useState('7d')
  const [selectedOrderId, setSelectedOrderId] = useState(null)

  const { orders, loading, refreshing, error, lastUpdated, reload, cancelOrder } =
    useSalesHistory(range)

  const rangeMeta = SALES_RANGES.find((r) => r.id === range) ?? SALES_RANGES[1]

  const analytics = useMemo(() => buildSalesAnalytics(orders, range), [orders, range])
  const { currentAllOrders, summary, series, paymentBreakdown, topItems } = analytics

  const selectedOrder = useMemo(
    () => currentAllOrders.find((o) => o.id === selectedOrderId) ?? null,
    [currentAllOrders, selectedOrderId]
  )

  const maxTopRevenue = topItems.length > 0 ? topItems[0].revenueCents : 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Sticky range & refresh toolbar */}
      <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 bg-canvas/90 px-3 py-2.5 backdrop-blur-sm sm:px-5 sm:py-3">
        <div
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 sm:gap-2"
          role="tablist"
          aria-label="Sales period"
        >
          {SALES_RANGES.map((item) => {
            const active = range === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(item.id)}
                className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:min-h-11 sm:px-4 sm:text-sm ${
                  active
                    ? 'bg-ink text-white shadow-xs'
                    : 'border border-stone-300/90 bg-white text-stone-700 hover:border-stone-400 hover:bg-stone-50 active:bg-stone-100'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Live</span>
            {lastUpdated && (
              <span className="text-emerald-700/80 tabular-nums">
                · {formatManilaTime(lastUpdated)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={reload}
            disabled={loading || refreshing}
            aria-label={loading || refreshing ? 'Refreshing sales' : 'Refresh sales'}
            title="Refresh sales"
            className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-11 sm:text-sm"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={`h-4 w-4 shrink-0 ${loading || refreshing ? 'animate-spin' : ''}`}
            >
              <path
                fillRule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
                clipRule="evenodd"
              />
            </svg>
            <span className="hidden sm:inline">
              {loading || refreshing ? 'Refreshing…' : 'Refresh'}
            </span>
          </button>
        </div>
      </div>

      {/* Main scrollable content */}
      <div className="flex-1 overflow-y-auto px-3 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-5">
        {loading && orders.length === 0 ? (
          <div className="flex h-64 items-center justify-center">
            <p className="text-base font-medium text-stone-600">Loading sales history…</p>
          </div>
        ) : error && orders.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center text-center">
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
          <div className="mx-auto max-w-7xl space-y-4 sm:space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                Could not refresh sales: {error}
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
              <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Total Sales
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-stone-900 tabular-nums sm:text-3xl">
                  {peso(summary.totalSales)}
                </p>
                <TrendPill
                  trend={summary.salesTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                  isCurrency
                />
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Orders
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-stone-900 tabular-nums sm:text-3xl">
                  {summary.orderCount.toLocaleString('en-PH')}
                </p>
                <TrendPill
                  trend={summary.ordersTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                />
                {summary.cancelledCount > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-stone-500 tabular-nums">
                    {summary.cancelledCount} cancelled ({peso(summary.cancelledTotal)} excluded)
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Avg. Order
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-stone-900 tabular-nums sm:text-3xl">
                  {peso(summary.avgOrder)}
                </p>
                <TrendPill
                  trend={summary.avgOrderTrend}
                  comparisonLabel={rangeMeta.comparisonLabel}
                  isCurrency
                />
              </div>

              <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Items Sold
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-stone-900 tabular-nums sm:text-3xl">
                  {summary.itemsSold.toLocaleString('en-PH')}
                </p>
                <p className="mt-2 text-xs font-medium text-stone-500 tabular-nums">
                  {summary.takeOutCount} Take Out · {summary.dineInCount} Dine In
                </p>
              </div>
            </div>

            {/* Sales Trend Graph */}
            <SalesTrendChart
              series={series}
              summary={summary}
              range={range}
              comparisonLabel={rangeMeta.comparisonLabel}
            />

            {/* Payment Breakdown & Top Items */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 sm:gap-5">
              <section className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  Payment Methods
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Share of active sales for {rangeMeta.label.toLowerCase()}
                </p>

                <div className="mt-4 space-y-3.5">
                  {paymentBreakdown.map((row) => (
                    <div key={row.method}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold text-stone-900">
                          {PAYMENT_METHOD_LABEL[row.method] ?? row.method}
                          <span className="ml-2 text-xs font-medium text-stone-500 tabular-nums">
                            {row.orderCount} {row.orderCount === 1 ? 'order' : 'orders'}
                          </span>
                        </span>
                        <span className="font-bold text-stone-900 tabular-nums">
                          {peso(row.total)}{' '}
                          <span className="text-xs font-medium text-stone-500">
                            ({row.sharePercent}%)
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-brand-600 transition-all duration-300"
                          style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  Top Selling Items
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Ranked by revenue in {rangeMeta.label.toLowerCase()}
                </p>

                {topItems.length === 0 ? (
                  <div className="mt-6 flex h-28 items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/60 text-xs font-medium text-stone-500">
                    No item sales recorded yet
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {topItems.map((item, idx) => {
                      const widthPct =
                        maxTopRevenue > 0 ? Math.round((item.revenueCents / maxTopRevenue) * 100) : 0
                      return (
                        <div key={item.name}>
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="min-w-0 truncate font-semibold text-stone-900">
                              <span className="mr-1.5 text-xs font-bold text-stone-400 tabular-nums">
                                #{idx + 1}
                              </span>
                              {item.name}
                            </span>
                            <span className="shrink-0 font-bold text-stone-900 tabular-nums">
                              {item.quantity}× · {peso(item.revenue)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-100">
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

            {/* Full Sales History Table */}
            <SalesHistoryList
              orders={currentAllOrders}
              range={range}
              rangeLabel={rangeMeta.label}
              onSelectOrder={(order) => setSelectedOrderId(order.id)}
            />
          </div>
        )}
      </div>

      <SaleDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrderId(null)}
        onCancelOrder={cancelOrder}
      />
    </div>
  )
}
