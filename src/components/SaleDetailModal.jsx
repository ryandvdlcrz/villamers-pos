import { useEffect, useState } from 'react'
import { formatManilaDateTime, peso } from '../lib/format'
import { ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL } from '../lib/order'
import {
  CANCELLABLE_STATUSES,
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
} from '../lib/sales'

export default function SaleDetailModal({ order, onClose, onCancelOrder, onDeleteOrder }) {
  const [confirmAction, setConfirmAction] = useState(null)
  const [busyAction, setBusyAction] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    setConfirmAction(null)
    setBusyAction(null)
    setActionError('')
  }, [order?.id])

  useEffect(() => {
    if (!order) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !busyAction) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [order, busyAction, onClose])

  if (!order) return null

  const canCancel = CANCELLABLE_STATUSES.has(order.status) && typeof onCancelOrder === 'function'
  const canDelete = typeof onDeleteOrder === 'function'
  const statusLabel = ORDER_STATUS_LABEL[order.status] ?? order.status
  const statusBadge = ORDER_STATUS_BADGE[order.status] ?? 'border-stone-200 bg-stone-100 text-stone-700'

  async function handleConfirmCancel() {
    if (!canCancel || busyAction) return
    setBusyAction('cancel')
    setActionError('')
    const result = await onCancelOrder(order.id)
    setBusyAction(null)
    if (result?.error) {
      setActionError(result.error)
      return
    }
    onClose()
  }

  async function handleConfirmDelete() {
    if (!canDelete || busyAction) return
    setBusyAction('delete')
    setActionError('')
    const result = await onDeleteOrder(order.id)
    setBusyAction(null)
    if (result?.error) {
      setActionError(result.error)
      return
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/65 p-0 sm:items-center sm:p-4"
      onClick={() => { if (!busyAction) onClose() }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-detail-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="border-b-2 border-brand-600 bg-ink px-5 py-4 text-white sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                {formatManilaDateTime(order.created_at)}
              </p>
              <h2 id="sale-detail-title" className="mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl">
                Ticket #{order.ticket_number}
              </h2>
            </div>

            <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadge}`}>
              {statusLabel}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-1 text-stone-200">
              {ORDER_TYPE_LABEL[order.order_type] ?? order.order_type}
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-stone-200">
              {PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
            <ul className="space-y-2">
              {(order.order_items ?? []).map((item) => {
                const details = [item.variant_name, item.selected_modifier].filter(Boolean).join(' · ')
                return (
                  <li key={item.id} className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-stone-900">
                        <span className="font-semibold">{item.quantity}×</span> {item.product_name}
                      </p>
                      {details && (
                        <p className="text-xs text-stone-600">{details}</p>
                      )}
                      <p className="text-xs text-stone-500 tabular-nums">
                        {peso(item.unit_price)} each
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
                      {peso(item.subtotal)}
                    </span>
                  </li>
                )
              })}
            </ul>

            {order.notes && (
              <p className="mt-3 border-t border-stone-200 pt-2.5 break-words text-xs text-stone-600">
                Note: {order.notes}
              </p>
            )}

            {order.payment_reference && (
              <p className="mt-1.5 break-words text-xs text-stone-600">
                Ref #: {order.payment_reference}
              </p>
            )}

            <div className="mt-3 flex items-baseline justify-between border-t border-stone-200 pt-3">
              <span className="font-bold text-stone-700">
                {order.status === 'cancelled' ? 'Order Total (Cancelled)' : 'Total Paid'}
              </span>
              <span
                className={`text-xl font-extrabold tabular-nums ${
                  order.status === 'cancelled' ? 'text-stone-400 line-through' : 'text-stone-900'
                }`}
              >
                {peso(order.total_amount)}
              </span>
            </div>
          </div>

          {order.payment_method === 'cash' && order.amount_tendered != null && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <div className="flex items-center justify-between">
                <span>Cash Tendered</span>
                <span className="font-semibold tabular-nums">{peso(order.amount_tendered)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-bold">Change Given</span>
                <span className="font-extrabold tabular-nums">{peso(order.change_amount ?? 0)}</span>
              </div>
            </div>
          )}

          {actionError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {actionError}
            </div>
          )}
        </div>

        <div className="border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          {confirmAction === 'cancel' ? (
            <div className="space-y-2.5">
              <p className="text-center text-sm font-semibold text-stone-800">
                Cancel Ticket #{order.ticket_number} and exclude it from sales totals?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setConfirmAction(null)}
                  className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleConfirmCancel}
                  className="min-h-11 cursor-pointer rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {busyAction === 'cancel' ? 'Cancelling…' : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          ) : confirmAction === 'delete' ? (
            <div className="space-y-2.5">
              <p className="text-center text-sm font-semibold text-stone-800">
                Permanently delete Ticket #{order.ticket_number}? This removes the order from sales history and cannot be undone.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setConfirmAction(null)}
                  className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleConfirmDelete}
                  className="min-h-11 cursor-pointer rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {busyAction === 'delete' ? 'Deleting…' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('cancel')}
                    className="min-h-11 cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100 active:bg-amber-200"
                  >
                    Cancel Order
                  </button>
                )}

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('delete')}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-100 active:bg-red-200"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-4 w-4 shrink-0"
                    >
                      <path
                        fillRule="evenodd"
                        d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-h-11 min-w-24 cursor-pointer rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-stone-800 active:bg-stone-900"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
