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

export default function SalesHistoryList({ orders, range, rangeLabel, onSelectOrder }) {
  const [search, setSearch] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('all')
  const [orderType, setOrderType] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  const filteredOrders = useMemo(
    () => filterSalesHistory(orders, { search, paymentMethod, orderType, status }),
    [orders, search, paymentMethod, orderType, status]
  )

  useEffect(() => {
    setPage(1)
  }, [search, paymentMethod, orderType, status, range])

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
    Boolean(search.trim()) ||
    paymentMethod !== 'all' ||
    orderType !== 'all' ||
    status !== 'all'

  function resetFilters() {
    setSearch('')
    setPaymentMethod('all')
    setOrderType('all')
    setStatus('all')
  }

  function handleExportCsv() {
    if (filteredOrders.length === 0) return
    const csv = buildSalesCsv(filteredOrders)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `villamers-sales-${range}-${getManilaDateKey()}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 px-4 py-3.5 sm:px-5 sm:py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">Sales History</h2>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-bold text-stone-700 tabular-nums">
              {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {rangeLabel} · Active total:{' '}
            <span className="font-semibold text-stone-800 tabular-nums">
              {peso(filteredValidTotal)}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={filteredOrders.length === 0}
          onClick={handleExportCsv}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-50 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
        >
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 border-b border-stone-200/80 bg-stone-50/60 px-4 py-3 sm:grid-cols-2 sm:px-5 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-5">
          <label htmlFor="sales-search" className="sr-only">
            Search ticket, item, note, or reference
          </label>
          <input
            id="sales-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket #, item, note, or ref…"
            className="min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="filter-payment" className="sr-only">
            Filter by payment method
          </label>
          <select
            id="filter-payment"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800"
          >
            <option value="all">All Payments</option>
            <option value="cash">Cash</option>
            <option value="gcash">GCash</option>
            <option value="card">Card</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="filter-order-type" className="sr-only">
            Filter by order type
          </label>
          <select
            id="filter-order-type"
            value={orderType}
            onChange={(e) => setOrderType(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800"
          >
            <option value="all">All Types</option>
            <option value="take_out">Take Out</option>
            <option value="dine_in">Dine In</option>
          </select>
        </div>

        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <label htmlFor="filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-11 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Sales</option>
            <option value="cancelled">Cancelled Only</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <p className="text-sm font-semibold text-stone-700">
            {orders.length === 0
              ? 'No orders recorded for this period yet.'
              : 'No orders match the current filters.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-800 hover:bg-stone-50"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70 text-xs font-bold uppercase tracking-wider text-stone-500">
                  <th className="px-5 py-3">Ticket</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {pageOrders.map((order) => {
                  const summary = summarizeItems(order.order_items)
                  const isCancelled = order.status === 'cancelled'
                  const statusBadge =
                    ORDER_STATUS_BADGE[order.status] ?? 'border-stone-200 bg-stone-100 text-stone-700'
                  return (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order)}
                      className="cursor-pointer transition-colors hover:bg-stone-50/90"
                    >
                      <td className="px-5 py-3.5 font-extrabold text-stone-900 tabular-nums">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectOrder(order)
                          }}
                          className="cursor-pointer text-left hover:text-brand-600"
                        >
                          #{order.ticket_number}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-stone-700">
                        <div className="font-medium text-stone-900">
                          {formatManilaDate(order.business_date || order.created_at)}
                        </div>
                        <div className="text-xs text-stone-500 tabular-nums">
                          {formatManilaTime(order.created_at)}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="truncate font-medium text-stone-800">{summary.text}</div>
                        <div className="text-xs text-stone-500">
                          {summary.qty} {summary.qty === 1 ? 'item' : 'items'}
                          {order.notes ? ` · ${order.notes}` : ''}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-stone-700">
                        {ORDER_TYPE_LABEL[order.order_type] ?? order.order_type}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-stone-700">
                        {PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadge}`}
                        >
                          {ORDER_STATUS_LABEL[order.status] ?? order.status}
                        </span>
                      </td>
                      <td
                        className={`whitespace-nowrap px-5 py-3.5 text-right font-bold tabular-nums ${
                          isCancelled ? 'text-stone-400 line-through' : 'text-stone-900'
                        }`}
                      >
                        {peso(order.total_amount)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="divide-y divide-stone-100 md:hidden">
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
                    className="w-full cursor-pointer px-4 py-3.5 text-left transition-colors hover:bg-stone-50 active:bg-stone-100"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-stone-900 tabular-nums">
                          #{order.ticket_number}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusBadge}`}
                        >
                          {ORDER_STATUS_LABEL[order.status] ?? order.status}
                        </span>
                      </div>
                      <span
                        className={`text-base font-extrabold tabular-nums ${
                          isCancelled ? 'text-stone-400 line-through' : 'text-stone-900'
                        }`}
                      >
                        {peso(order.total_amount)}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-sm font-medium text-stone-800">
                      {summary.text}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-500">
                      <span>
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

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-stone-200/80 px-4 py-3 sm:px-5">
              <span className="text-xs font-medium text-stone-600 tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
