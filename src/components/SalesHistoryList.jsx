import { useEffect, useMemo, useState } from 'react'
import { formatManilaDate, formatManilaTime, peso } from '../lib/format'
import {
  fromCentavos,
  ORDER_TYPE_LABEL,
  PAYMENT_METHOD_LABEL,
  toCentavos,
} from '../lib/order'
import {
  buildSalesCsv,
  filterSalesHistory,
  getManilaDateKey,
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
} from '../lib/sales'

const PAGE_SIZE = 20

function summarizeItems(orderItems) {
  const list = orderItems ?? []
  if (list.length === 0) return { text: 'No items', qty: 0 }
  const qty = list.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  const preview = list
    .slice(0, 2)
    .map((item) => `${item.quantity}× ${item.product_name}`)
    .join(', ')
  const extra = list.length > 2 ? ` +${list.length - 2} more` : ''
  return { text: `${preview}${extra}`, qty }
}

export default function SalesHistoryList({
  orders,
  range,
  rangeLabel,
  selectedDate = '',
  onSelectDate,
  loading = false,
  error = null,
  onRetry,
  onSelectOrder,
}) {
  const [search, setSearch] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('all')
  const [orderType, setOrderType] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  const todayKey = getManilaDateKey()

  const filteredOrders = useMemo(
    () =>
      filterSalesHistory(orders, {
        search,
        paymentMethod,
        orderType,
        status,
        date: selectedDate,
      }),
    [orders, search, paymentMethod, orderType, status, selectedDate]
  )

  useEffect(() => {
    setPage(1)
  }, [search, paymentMethod, orderType, status, range, selectedDate])

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredOrders.slice(start, start + PAGE_SIZE)
  }, [filteredOrders, safePage])

  const filteredValidTotal = useMemo(() => {
    let cents = 0
    for (const order of filteredOrders) {
      if (order.status !== 'cancelled') {
        cents += toCentavos(order.total_amount)
      }
    }
    return fromCentavos(cents)
  }, [filteredOrders])

  const hasActiveFilters =
    Boolean(selectedDate) ||
    Boolean(search.trim()) ||
    paymentMethod !== 'all' ||
    orderType !== 'all' ||
    status !== 'all'

  function resetFilters() {
    setSearch('')
    setPaymentMethod('all')
    setOrderType('all')
    setStatus('all')
    if (onSelectDate) onSelectDate('')
  }

  function handleExportCsv() {
    if (filteredOrders.length === 0) return
    const csv = buildSalesCsv(filteredOrders)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = selectedDate
      ? `villamers-sales-${selectedDate}.csv`
      : `villamers-sales-${range}-${getManilaDateKey()}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const activeScopeLabel = selectedDate ? formatManilaDate(selectedDate) : rangeLabel

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200/80 px-3.5 py-3 sm:px-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-stone-900">Sales History</h2>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold text-stone-700 tabular-nums">
              {filteredOrders.length}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-stone-500">
            <span className={selectedDate ? 'font-semibold text-brand-700' : ''}>
              {activeScopeLabel}
            </span>{' '}
            ·{' '}
            <span className="font-semibold text-stone-800 tabular-nums">
              {peso(filteredValidTotal)}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={loading || filteredOrders.length === 0}
            onClick={handleExportCsv}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 hover:bg-stone-50 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="shrink-0 space-y-2 border-b border-stone-200/80 bg-stone-50/70 px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-col gap-1.5 sm:flex-row">
          <div className="min-w-0 flex-1">
            <label htmlFor="sales-search" className="sr-only">
              Search ticket, item, note, or reference
            </label>
            <input
              id="sales-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket #, item, note, or ref…"
              className="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <label htmlFor="sales-history-date" className="sr-only">
              Filter sales history by specific date
            </label>
            <input
              id="sales-history-date"
              type="date"
              max={todayKey}
              value={selectedDate}
              onChange={(e) => onSelectDate?.(e.target.value)}
              title="Filter by specific day"
              className={`min-h-10 w-full cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:w-auto ${
                selectedDate
                  ? 'border-brand-600 bg-brand-50/60 text-brand-800'
                  : 'border-stone-300 bg-white text-stone-700'
              }`}
            />
            {selectedDate && (
              <button
                type="button"
                onClick={() => onSelectDate?.('')}
                aria-label="Clear date filter"
                title="Show all dates in period"
                className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-base font-bold text-stone-600 hover:bg-stone-100"
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <div>
            <label htmlFor="filter-payment" className="sr-only">
              Filter by payment method
            </label>
            <select
              id="filter-payment"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="min-h-9 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800"
            >
              <option value="all">All Payments</option>
              <option value="cash">Cash</option>
              <option value="gcash">GCash</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-order-type" className="sr-only">
              Filter by order type
            </label>
            <select
              id="filter-order-type"
              value={orderType}
              onChange={(e) => setOrderType(e.target.value)}
              className="min-h-9 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800"
            >
              <option value="all">All Types</option>
              <option value="take_out">Take Out</option>
              <option value="dine_in">Dine In</option>
            </select>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="filter-status" className="sr-only">
              Filter by status
            </label>
            <select
              id="filter-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="min-h-9 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Sales</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-44 flex-1 items-center justify-center px-4 py-8 text-center">
          <p className="text-sm font-medium text-stone-600">
            Loading sales for {formatManilaDate(selectedDate)}…
          </p>
        </div>
      ) : error ? (
        <div className="flex min-h-44 flex-1 flex-col items-center justify-center px-4 py-8 text-center">
          <p role="alert" className="text-sm font-medium text-red-700">
            Could not load that date: {error}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 min-h-9 cursor-pointer rounded-xl bg-brand-600 px-4 text-xs font-bold text-white hover:bg-brand-500"
            >
              Try again
            </button>
          )}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="flex min-h-44 flex-1 flex-col items-center justify-center px-4 py-8 text-center">
          <p className="text-sm font-semibold text-stone-700">
            {orders.length === 0
              ? selectedDate
                ? `No orders recorded on ${formatManilaDate(selectedDate)}.`
                : 'No orders recorded for this period yet.'
              : 'No orders match the current filters.'}
          </p>
          {selectedDate && orders.length === 0 ? (
            <button
              type="button"
              onClick={() => onSelectDate?.('')}
              className="mt-3 min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50"
            >
              Show {rangeLabel}
            </button>
          ) : hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="max-h-[420px] flex-1 divide-y divide-stone-100 overflow-y-auto bento:max-h-none bento:min-h-0">
          {pageOrders.map((order) => {
            const summary = summarizeItems(order.order_items)
            const isCancelled = order.status === 'cancelled'
            const statusBadge =
              ORDER_STATUS_BADGE[order.status] ?? 'border-stone-200 bg-stone-100 text-stone-700'
            return (
              <li key={order.id}>
                <button
                  type="button"
                  onClick={() => onSelectOrder(order)}
                  className="w-full cursor-pointer px-3.5 py-2.5 text-left transition-colors hover:bg-stone-50/90 active:bg-stone-100 sm:px-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-sm font-extrabold text-stone-900 tabular-nums">
                        #{order.ticket_number}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusBadge}`}
                      >
                        {ORDER_STATUS_LABEL[order.status] ?? order.status}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-extrabold tabular-nums ${
                        isCancelled ? 'text-stone-400 line-through' : 'text-stone-900'
                      }`}
                    >
                      {peso(order.total_amount)}
                    </span>
                  </div>

                  <p className="mt-1 truncate text-xs font-medium text-stone-800 sm:text-sm">
                    {summary.text}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                    <span className="tabular-nums">
                      {formatManilaDate(order.business_date || order.created_at)} ·{' '}
                      {formatManilaTime(order.created_at)}
                    </span>
                    <span>·</span>
                    <span>{ORDER_TYPE_LABEL[order.order_type] ?? order.order_type}</span>
                    <span>·</span>
                    <span>{PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method}</span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && !error && totalPages > 1 && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-stone-200/80 bg-stone-50/50 px-3.5 py-2.5 sm:px-4">
          <span className="text-xs font-medium text-stone-600 tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
