import { peso } from '../lib/format'
import {
  fromCentavos,
  MAX_ITEM_QUANTITY,
  ORDER_TYPE_LABEL,
  toCentavos,
} from '../lib/order'
import ProductImage from './ProductImage'

const ORDER_TYPES = ['take_out', 'dine_in']

export default function CartPanel({
  items,
  orderType,
  onOrderTypeChange,
  notes,
  onNotesChange,
  itemCount,
  total,
  unavailableCount = 0,
  onSetQuantity,
  onRemoveItem,
  onRemoveUnavailable,
  onClear,
  onCheckout,
  onCloseMobile,
  isDrawer = false,
}) {
  return (
    <aside className="flex h-full min-h-0 flex-col bg-white">
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-b border-stone-200 px-3.5 lg:px-4 ${
          isDrawer
            ? 'pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 lg:py-3'
            : 'py-2.5 lg:py-3'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-lg font-bold text-stone-900">Current Order</h2>
          <span className="shrink-0 rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-bold text-stone-800 tabular-nums">
            {itemCount}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-semibold text-stone-600 hover:bg-brand-50 hover:text-brand-700 active:bg-brand-100"
            >
              Clear
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="min-h-11 cursor-pointer rounded-xl border border-stone-300 px-3.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 active:bg-stone-100"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="shrink-0 border-b border-stone-200 px-3.5 py-2.5 lg:px-4 lg:py-3">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1" role="group" aria-label="Order type">
          {ORDER_TYPES.map((type) => {
            const active = orderType === type
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => onOrderTypeChange(type)}
                className={`min-h-11 cursor-pointer rounded-lg text-sm font-bold transition ${
                  active
                    ? 'bg-ink text-white shadow-xs'
                    : 'text-stone-700 hover:bg-stone-200/70 active:bg-stone-200'
                }`}
              >
                {ORDER_TYPE_LABEL[type]}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-2.5 lg:px-4 lg:py-3">
        {unavailableCount > 0 && (
          <div
            role="alert"
            className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800"
          >
            <span>
              {unavailableCount} {unavailableCount === 1 ? 'item is' : 'items are'} no longer available.
            </span>
            {onRemoveUnavailable && (
              <button
                type="button"
                onClick={onRemoveUnavailable}
                className="shrink-0 cursor-pointer rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700"
              >
                Remove
              </button>
            )}
          </div>
        )}

        {items.length === 0 ? (
          <div className="flex h-full min-h-40 items-center justify-center text-center">
            <p className="text-sm font-medium text-stone-500">
              Tap menu items to start an order
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5 lg:space-y-3">
            {items.map((item) => {
              const subtitle = [item.variantName, item.modifierName].filter(Boolean).join(' · ')
              const lineSubtotal = fromCentavos(toCentavos(item.unitPrice) * item.quantity)
              const isUnavailable = Boolean(item.unavailableReason)

              return (
                <li
                  key={item.key}
                  className={`rounded-xl border p-2.5 lg:p-3 ${
                    isUnavailable
                      ? 'border-red-300 bg-red-50/70'
                      : 'border-stone-200 bg-stone-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-stone-200/70">
                        <ProductImage
                          product={{ name: item.productName }}
                          className={`h-full w-full object-cover ${isUnavailable ? 'grayscale' : ''}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="break-words font-semibold text-stone-900">{item.productName}</p>
                          {isUnavailable && (
                            <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              {item.unavailableReason}
                            </span>
                          )}
                        </div>
                        {subtitle && (
                          <p className="mt-0.5 break-words text-sm text-stone-600">{subtitle}</p>
                        )}
                        <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
                          {peso(item.unitPrice)} each
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-bold text-stone-900 tabular-nums">
                      {peso(lineSubtotal)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.productName}`}
                        onClick={() => onSetQuantity(item.key, item.quantity - 1)}
                        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 hover:bg-stone-100 active:bg-stone-100"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center text-base font-bold text-stone-900 tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.productName}`}
                        disabled={isUnavailable || item.quantity >= MAX_ITEM_QUANTITY}
                        onClick={() => onSetQuantity(item.key, item.quantity + 1)}
                        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 hover:bg-stone-100 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-medium text-stone-600 hover:bg-stone-200/70 active:bg-stone-200 active:text-stone-900"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div
        className={`shrink-0 border-t border-stone-200 bg-canvas/80 px-3.5 pt-3 lg:px-4 lg:pt-3.5 ${
          isDrawer ? 'pb-[calc(0.875rem+env(safe-area-inset-bottom))]' : 'pb-3.5 lg:pb-4'
        }`}
      >
        <label htmlFor="order-notes" className="sr-only">
          Order notes
        </label>
        <input
          id="order-notes"
          type="text"
          maxLength={200}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Order notes (e.g. extra crispy, cut in 8)"
          className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 placeholder:text-stone-400"
        />

        <div className="mt-3 flex items-baseline justify-between">
          <span className="text-base font-semibold text-stone-700">Total</span>
          <span className="text-2xl font-bold text-stone-900 tabular-nums">{peso(total)}</span>
        </div>

        <button
          type="button"
          disabled={items.length === 0 || unavailableCount > 0}
          onClick={onCheckout}
          className="mt-3 min-h-12 w-full cursor-pointer rounded-xl bg-brand-600 px-4 py-3 text-lg font-bold text-white hover:bg-brand-500 active:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {unavailableCount > 0 ? 'Remove unavailable items' : `Charge ${peso(total)}`}
        </button>
      </div>
    </aside>
  )
}
