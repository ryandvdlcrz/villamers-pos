import { peso } from '../lib/format'
import {
  fromCentavos,
  ORDER_TYPE_LABEL,
  PAYMENT_METHOD_LABEL,
  toCentavos,
} from '../lib/order'

export default function OrderConfirmationModal({ order, onDone }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-confirmed-title"
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-md sm:rounded-2xl">
        <div className="border-b-2 border-brand-600 bg-ink px-5 py-5 text-center text-white sm:px-6 sm:py-6">
          <img
            src="/brand/villamers-mark.png"
            alt=""
            className="mx-auto mb-2 h-8 w-8"
          />
          <p className="text-xs font-bold uppercase tracking-widest text-brand-200">
            Order Placed
          </p>
          <h2 id="order-confirmed-title" className="mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">
            Ticket #{order.ticketNumber}
          </h2>
          <div className="mt-3 flex items-center justify-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-1 text-stone-200">
              {ORDER_TYPE_LABEL[order.orderType]}
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-stone-200">
              {PAYMENT_METHOD_LABEL[order.paymentMethod]}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {order.paymentMethod === 'cash' && order.amountTendered != null && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center justify-between text-sm text-emerald-900">
                <span>Cash Tendered</span>
                <span className="font-semibold tabular-nums">{peso(order.amountTendered)}</span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between text-emerald-950">
                <span className="text-sm font-bold">Change Due</span>
                <span className="text-2xl font-extrabold tabular-nums">
                  {peso(order.changeAmount ?? 0)}
                </span>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
            <ul className="space-y-1.5">
              {order.items.map((item) => {
                const details = [item.variantName, item.modifierName].filter(Boolean).join(' · ')
                const lineTotal = fromCentavos(toCentavos(item.unitPrice) * item.quantity)
                return (
                  <li key={item.key} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words text-stone-800">
                      <span className="font-semibold">{item.quantity}×</span> {item.productName}
                      {details ? ` (${details})` : ''}
                    </span>
                    <span className="shrink-0 font-semibold text-stone-900 tabular-nums">
                      {peso(lineTotal)}
                    </span>
                  </li>
                )
              })}
            </ul>

            {order.notes && (
              <p className="mt-2.5 border-t border-stone-200 pt-2 break-words text-xs text-stone-600">
                Note: {order.notes}
              </p>
            )}

            {order.paymentReference && (
              <p className="mt-1.5 break-words text-xs text-stone-600">
                Ref #: {order.paymentReference}
              </p>
            )}

            <div className="mt-3 flex items-baseline justify-between border-t border-stone-200 pt-3">
              <span className="font-bold text-stone-700">Total Paid</span>
              <span className="text-xl font-extrabold text-stone-900 tabular-nums">
                {peso(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <button
            type="button"
            autoFocus
            onClick={onDone}
            className="min-h-12 w-full cursor-pointer rounded-xl bg-brand-600 px-4 py-3 text-lg font-bold text-white hover:bg-brand-500 active:bg-brand-700"
          >
            New Order
          </button>
        </div>
      </div>
    </div>
  )
}
