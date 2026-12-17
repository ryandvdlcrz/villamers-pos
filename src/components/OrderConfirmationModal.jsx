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
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-confirmed-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="bg-stone-900 px-6 py-6 text-center text-stone-50">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Order Placed
          </p>
          <h2 id="order-confirmed-title" className="mt-1 text-4xl font-extrabold">
            Ticket #{order.ticketNumber}
          </h2>
          <div className="mt-3 flex items-center justify-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-stone-800 px-3 py-1 text-stone-200">
              {ORDER_TYPE_LABEL[order.orderType]}
            </span>
            <span className="rounded-full bg-stone-800 px-3 py-1 text-stone-200">
              {PAYMENT_METHOD_LABEL[order.paymentMethod]}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {order.paymentMethod === 'cash' && order.amountTendered != null && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center justify-between text-sm text-emerald-900">
                <span>Cash Tendered</span>
                <span className="font-semibold">{peso(order.amountTendered)}</span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between text-emerald-950">
                <span className="text-sm font-bold">Change Due</span>
                <span className="text-2xl font-extrabold">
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
                    <span className="text-stone-800">
                      <span className="font-semibold">{item.quantity}×</span> {item.productName}
                      {details ? ` (${details})` : ''}
                    </span>
                    <span className="shrink-0 font-semibold text-stone-900">
                      {peso(lineTotal)}
                    </span>
                  </li>
                )
              })}
            </ul>

            {order.notes && (
              <p className="mt-2.5 border-t border-stone-200 pt-2 text-xs text-stone-600">
                Note: {order.notes}
              </p>
            )}

            {order.paymentReference && (
              <p className="mt-1.5 text-xs text-stone-600">
                Ref #: {order.paymentReference}
              </p>
            )}

            <div className="mt-3 flex items-baseline justify-between border-t border-stone-200 pt-3">
              <span className="font-bold text-stone-700">Total Paid</span>
              <span className="text-xl font-extrabold text-stone-900">
                {peso(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-stone-200 bg-stone-50 px-6 py-4">
          <button
            type="button"
            autoFocus
            onClick={onDone}
            className="min-h-12 w-full rounded-xl bg-amber-500 px-4 py-3 text-lg font-bold text-stone-900 active:bg-amber-600"
          >
            New Order
          </button>
        </div>
      </div>
    </div>
  )
}
