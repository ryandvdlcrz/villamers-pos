import { useEffect, useMemo, useState } from 'react'
import { peso } from '../lib/format'
import {
  fromCentavos,
  getQuickTenderAmounts,
  ORDER_TYPE_LABEL,
  PAYMENT_METHOD_LABEL,
  toCentavos,
} from '../lib/order'

const PAYMENT_METHODS = ['cash', 'gcash', 'card']

export default function CheckoutModal({
  items,
  orderType,
  notes,
  total,
  totalCents,
  submitting,
  error,
  onConfirm,
  onClose,
}) {
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [tenderedInput, setTenderedInput] = useState('')
  const [paymentReference, setPaymentReference] = useState('')

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, submitting])

  const quickAmounts = useMemo(() => getQuickTenderAmounts(total), [total])
  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  )

  const cashEvaluation = useMemo(() => {
    if (paymentMethod !== 'cash') {
      return { valid: true, amountTendered: null, status: 'non-cash' }
    }

    const trimmed = tenderedInput.trim()
    if (!trimmed) {
      return { valid: true, amountTendered: null, status: 'blank' }
    }

    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { valid: false, amountTendered: null, status: 'invalid' }
    }

    const tenderedCents = toCentavos(parsed)
    if (tenderedCents < totalCents) {
      return {
        valid: false,
        amountTendered: fromCentavos(tenderedCents),
        shortAmount: fromCentavos(totalCents - tenderedCents),
        status: 'short',
      }
    }

    return {
      valid: true,
      amountTendered: fromCentavos(tenderedCents),
      changeAmount: fromCentavos(tenderedCents - totalCents),
      status: 'sufficient',
    }
  }, [paymentMethod, tenderedInput, totalCents])

  const canSubmit = !submitting && items.length > 0 && cashEvaluation.valid

  function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    onConfirm({
      paymentMethod,
      amountTendered: cashEvaluation.amountTendered,
      paymentReference: paymentMethod === 'cash' ? null : paymentReference,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4"
      onClick={() => { if (!submitting) onClose() }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="checkout-title" className="text-xl font-bold text-stone-900">
              Checkout
            </h2>
            <p className="mt-0.5 text-sm text-stone-600">
              {ORDER_TYPE_LABEL[orderType]} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-11 rounded-xl px-3 text-sm font-semibold text-stone-600 active:bg-stone-100 disabled:opacity-40"
          >
            Back
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex items-baseline justify-between rounded-2xl bg-stone-900 px-5 py-4 text-stone-50">
            <span className="text-sm font-semibold uppercase tracking-wide text-stone-300">
              Total Due
            </span>
            <span className="text-3xl font-bold">{peso(total)}</span>
          </div>

          <div className="max-h-36 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
            <ul className="space-y-1.5">
              {items.map((item) => {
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
            {notes.trim() && (
              <p className="mt-2 border-t border-stone-200 pt-2 text-xs text-stone-600">
                Note: {notes.trim()}
              </p>
            )}
          </div>

          <section>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-stone-700">
              Payment Method
            </h3>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Payment method">
              {PAYMENT_METHODS.map((method) => {
                const selected = paymentMethod === method
                return (
                  <button
                    key={method}
                    type="button"
                    disabled={submitting}
                    aria-pressed={selected}
                    onClick={() => setPaymentMethod(method)}
                    className={`min-h-12 rounded-xl border text-base font-bold transition ${
                      selected
                        ? 'border-stone-900 bg-stone-900 text-stone-50'
                        : 'border-stone-300 bg-white text-stone-800 active:bg-stone-100'
                    }`}
                  >
                    {PAYMENT_METHOD_LABEL[method]}
                  </button>
                )
              })}
            </div>
          </section>

          {paymentMethod === 'cash' ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="amount-tendered"
                  className="text-sm font-bold uppercase tracking-wide text-stone-700"
                >
                  Amount Tendered
                </label>
                {tenderedInput && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setTenderedInput('')}
                    className="text-xs font-semibold text-stone-600 underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <input
                id="amount-tendered"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                disabled={submitting}
                value={tenderedInput}
                onChange={(e) => setTenderedInput(e.target.value)}
                placeholder="Exact or enter amount"
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-xl font-bold text-stone-900 placeholder:text-base placeholder:font-normal placeholder:text-stone-400"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setTenderedInput(String(total))}
                  className="min-h-11 rounded-xl border border-stone-300 bg-stone-100 px-3.5 text-sm font-bold text-stone-800 active:bg-stone-200"
                >
                  Exact ({peso(total)})
                </button>
                {quickAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={submitting}
                    onClick={() => setTenderedInput(String(amt))}
                    className="min-h-11 rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-bold text-stone-800 active:bg-stone-100"
                  >
                    {peso(amt)}
                  </button>
                ))}
              </div>

              {cashEvaluation.status === 'sufficient' && (
                <div className="flex items-baseline justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
                  <span className="text-sm font-semibold">Change Due</span>
                  <span className="text-xl font-bold">
                    {peso(cashEvaluation.changeAmount)}
                  </span>
                </div>
              )}

              {cashEvaluation.status === 'short' && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  Short by {peso(cashEvaluation.shortAmount)}
                </div>
              )}

              {cashEvaluation.status === 'invalid' && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  Enter a valid cash amount
                </div>
              )}

              {cashEvaluation.status === 'blank' && (
                <p className="text-xs text-stone-500">
                  Leave blank for exact cash
                </p>
              )}
            </section>
          ) : (
            <section>
              <label
                htmlFor="payment-reference"
                className="mb-2 block text-sm font-bold uppercase tracking-wide text-stone-700"
              >
                Reference Number
              </label>
              <input
                id="payment-reference"
                type="text"
                maxLength={100}
                disabled={submitting}
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder={
                  paymentMethod === 'gcash'
                    ? 'GCash reference # (optional)'
                    : 'Approval / last 4 digits (optional)'
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400"
              />
            </section>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-stone-200 bg-stone-50 px-6 py-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-12 w-full rounded-xl bg-amber-500 px-4 py-3 text-lg font-bold text-stone-900 active:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Placing order…' : 'Confirm & Place Order'}
          </button>
        </div>
      </form>
    </div>
  )
}
