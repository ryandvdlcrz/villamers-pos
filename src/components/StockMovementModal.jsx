import { useEffect, useMemo, useState } from 'react'
import { peso } from '../lib/format'
import {
  formatNumber,
  formatQuantity,
  formatSignedQuantity,
  toNumber,
  WASTE_REASONS,
} from '../lib/inventory'

const MODE_TABS = [
  { id: 'stock_in', label: 'Stock In' },
  { id: 'waste', label: 'Log Waste' },
  { id: 'adjustment', label: 'Adjust Stock' },
]

export default function StockMovementModal({
  open,
  initialMode = 'stock_in',
  initialItemId = '',
  items = [],
  onClose,
  onSubmit,
}) {
  const activeItems = useMemo(
    () => (items ?? []).filter((item) => item?.is_active !== false),
    [items]
  )

  const [mode, setMode] = useState(initialMode)
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [adjustMethod, setAdjustMethod] = useState('set_exact') // 'set_exact' | 'delta'
  const [exactCount, setExactCount] = useState('')
  const [totalCost, setTotalCost] = useState('')
  const [supplier, setSupplier] = useState('')
  const [supplierEdited, setSupplierEdited] = useState(false)
  const [expiryDate, setExpiryDate] = useState('')
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const selectedItem = useMemo(
    () => activeItems.find((item) => item.id === itemId) ?? activeItems[0] ?? null,
    [activeItems, itemId]
  )

  useEffect(() => {
    if (!open) return
    const nextItem =
      activeItems.find((item) => item.id === initialItemId) ?? activeItems[0] ?? null
    setMode(initialMode || 'stock_in')
    setItemId(nextItem?.id ?? '')
    setQuantity('')
    setAdjustMethod('set_exact')
    setExactCount('')
    setTotalCost('')
    setSupplier(nextItem?.default_supplier ?? '')
    setSupplierEdited(false)
    setExpiryDate('')
    setReason(initialMode === 'waste' ? WASTE_REASONS[0] : '')
    setNotes('')
    setSubmitting(false)
    setError('')
  }, [open, initialMode, initialItemId, activeItems])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, submitting, onClose])

  if (!open) return null

  function handleSelectItem(nextId) {
    setItemId(nextId)
    setError('')
    if (!supplierEdited) {
      const next = activeItems.find((item) => item.id === nextId)
      setSupplier(next?.default_supplier ?? '')
    }
  }

  function handleSwitchMode(nextMode) {
    setMode(nextMode)
    setError('')
    if (nextMode === 'waste' && !reason) {
      setReason(WASTE_REASONS[0])
    } else if (nextMode !== 'waste' && WASTE_REASONS.includes(reason)) {
      setReason('')
    }
  }

  const currentStock = toNumber(selectedItem?.current_stock, 0)
  const unit = selectedItem?.unit ?? ''

  let computedDelta = null
  if (selectedItem) {
    if (mode === 'stock_in') {
      const q = quantity.trim() === '' ? NaN : Number(quantity)
      if (Number.isFinite(q) && q > 0) computedDelta = Math.round(q * 1000) / 1000
    } else if (mode === 'waste') {
      const q = quantity.trim() === '' ? NaN : Number(quantity)
      if (Number.isFinite(q) && q > 0) computedDelta = -Math.round(q * 1000) / 1000
    } else if (mode === 'adjustment') {
      if (adjustMethod === 'set_exact') {
        const target = exactCount.trim() === '' ? NaN : Number(exactCount)
        if (Number.isFinite(target) && target >= 0) {
          computedDelta = Math.round((target - currentStock) * 1000) / 1000
        }
      } else {
        const d = quantity.trim() === '' ? NaN : Number(quantity)
        if (Number.isFinite(d) && d !== 0) {
          computedDelta = Math.round(d * 1000) / 1000
        }
      }
    }
  }

  const previewAfter =
    computedDelta !== null ? Math.round((currentStock + computedDelta) * 1000) / 1000 : null

  const parsedCost = totalCost.trim() === '' ? null : Number(totalCost)
  const unitCostPreview =
    mode === 'stock_in' &&
    computedDelta != null &&
    computedDelta > 0 &&
    parsedCost != null &&
    Number.isFinite(parsedCost) &&
    parsedCost >= 0
      ? parsedCost / computedDelta
      : null

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting || !selectedItem) return

    if (mode === 'stock_in') {
      const q = Number(quantity)
      if (!Number.isFinite(q) || q <= 0) {
        setError('Enter a quantity greater than 0.')
        return
      }
      if (parsedCost !== null && (!Number.isFinite(parsedCost) || parsedCost < 0)) {
        setError('Total cost must be 0 or greater.')
        return
      }
    } else if (mode === 'waste') {
      const q = Number(quantity)
      if (!Number.isFinite(q) || q <= 0) {
        setError('Enter a waste quantity greater than 0.')
        return
      }
    } else if (mode === 'adjustment') {
      if (adjustMethod === 'set_exact') {
        const target = exactCount.trim() === '' ? NaN : Number(exactCount)
        if (!Number.isFinite(target) || target < 0) {
          setError('Counted stock must be 0 or greater.')
          return
        }
      }
      if (computedDelta === null || computedDelta === 0) {
        setError('Adjustment must change the current stock balance.')
        return
      }
    }

    if (previewAfter === null || previewAfter < 0) {
      setError(`Insufficient stock: current balance is ${formatQuantity(currentStock, unit)}.`)
      return
    }

    setSubmitting(true)
    setError('')

    const result = await onSubmit({
      itemId: selectedItem.id,
      movementType: mode,
      quantityDelta: computedDelta,
      totalCost: mode === 'stock_in' ? parsedCost : null,
      supplier: mode === 'stock_in' ? supplier : null,
      reason:
        reason.trim() ||
        (mode === 'adjustment'
          ? adjustMethod === 'set_exact'
            ? 'Physical Stock Count'
            : 'Manual Adjustment'
          : null),
      expiryDate: mode === 'stock_in' ? expiryDate : null,
      notes,
    })

    setSubmitting(false)
    if (result?.error) {
      setError(result.error)
      return
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/65 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-movement-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="border-b-2 border-brand-600 bg-ink px-5 py-4 text-white sm:px-6 sm:py-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
            Stock Movement
          </p>
          <h2 id="stock-movement-modal-title" className="mt-1 text-xl font-extrabold sm:text-2xl">
            {mode === 'stock_in'
              ? 'Record Stock In'
              : mode === 'waste'
                ? 'Log Waste / Spoilage'
                : 'Adjust Stock Balance'}
          </h2>

          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-white/10 p-1">
            {MODE_TABS.map((tab) => {
              const active = mode === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSwitchMode(tab.id)}
                  className={`min-h-9 cursor-pointer rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {activeItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-5 text-center text-sm text-stone-600">
                No active inventory items yet. Add an inventory item first before recording stock movements.
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="mov-item-select" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                    Inventory Item *
                  </label>
                  <select
                    id="mov-item-select"
                    value={selectedItem?.id ?? ''}
                    onChange={(e) => handleSelectItem(e.target.value)}
                    className="mt-1.5 min-h-11 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-900 focus:border-brand-600 focus:outline-none"
                  >
                    {activeItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({formatQuantity(item.current_stock, item.unit)})
                      </option>
                    ))}
                  </select>
                </div>

                {mode === 'adjustment' && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-stone-200 bg-stone-50 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustMethod('set_exact')
                        setError('')
                      }}
                      className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        adjustMethod === 'set_exact'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Set exact count
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustMethod('delta')
                        setError('')
                      }}
                      className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        adjustMethod === 'delta'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Adjust by +/-
                    </button>
                  </div>
                )}

                {mode === 'stock_in' && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="mov-qty-in" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Quantity Added ({unit}) *
                        </label>
                        <input
                          id="mov-qty-in"
                          type="number"
                          step="any"
                          min="0.001"
                          required
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          placeholder={`e.g., 2000`}
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="mov-cost-in" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Total Cost (₱)
                        </label>
                        <input
                          id="mov-cost-in"
                          type="number"
                          step="0.01"
                          min="0"
                          value={totalCost}
                          onChange={(e) => setTotalCost(e.target.value)}
                          placeholder="Optional"
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                        {unitCostPreview !== null && (
                          <p className="mt-1 text-[11px] font-medium text-emerald-700 tabular-nums">
                            {peso(unitCostPreview)} / {unit}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="mov-supplier" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Supplier
                        </label>
                        <input
                          id="mov-supplier"
                          type="text"
                          value={supplier}
                          onChange={(e) => {
                            setSupplier(e.target.value)
                            setSupplierEdited(true)
                          }}
                          placeholder="Optional"
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="mov-expiry" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Expiry Date
                        </label>
                        <input
                          id="mov-expiry"
                          type="date"
                          value={expiryDate}
                          onChange={(e) => setExpiryDate(e.target.value)}
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode === 'waste' && (
                  <>
                    <div>
                      <label htmlFor="mov-qty-waste" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                        Quantity Wasted ({unit}) *
                      </label>
                      <input
                        id="mov-qty-waste"
                        type="number"
                        step="any"
                        min="0.001"
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        placeholder={`Max ${formatNumber(currentStock)} ${unit}`}
                        className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                        Reason
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {WASTE_REASONS.map((preset) => {
                          const active = reason === preset
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setReason(preset)}
                              className={`min-h-8 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                              }`}
                            >
                              {preset}
                            </button>
                          )
                        })}
                      </div>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Or type a custom reason…"
                        aria-label="Custom waste reason"
                        className="mt-2 min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {mode === 'adjustment' && (
                  <>
                    {adjustMethod === 'set_exact' ? (
                      <div>
                        <label htmlFor="mov-exact-count" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Actual Counted Stock ({unit}) *
                        </label>
                        <input
                          id="mov-exact-count"
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={exactCount}
                          onChange={(e) => setExactCount(e.target.value)}
                          placeholder={`Current: ${formatNumber(currentStock)} ${unit}`}
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="mov-qty-delta" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                          Adjustment Amount (+/- {unit}) *
                        </label>
                        <input
                          id="mov-qty-delta"
                          type="number"
                          step="any"
                          required
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          placeholder="e.g., +5 or -2.5"
                          className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="mov-adj-reason" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                        Reason
                      </label>
                      <input
                        id="mov-adj-reason"
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={
                          adjustMethod === 'set_exact'
                            ? 'Physical Stock Count'
                            : 'Manual Adjustment'
                        }
                        className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="mov-notes" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                    Notes
                  </label>
                  <input
                    id="mov-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional receipt #, batch, or remarks…"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                  />
                </div>

                {/* Live Stock Preview */}
                <div
                  className={`rounded-xl border p-3.5 text-sm ${
                    previewAfter !== null && previewAfter < 0
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-stone-200 bg-stone-50 text-stone-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Stock Preview
                    </span>
                    {computedDelta !== null && (
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          computedDelta > 0
                            ? 'text-emerald-700'
                            : computedDelta < 0
                              ? 'text-red-700'
                              : 'text-stone-500'
                        }`}
                      >
                        {formatSignedQuantity(computedDelta, unit)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-semibold text-stone-600">
                      {formatQuantity(currentStock, unit)}
                    </span>
                    <span className="text-stone-400">→</span>
                    <span className="text-base font-extrabold text-stone-900">
                      {previewAfter !== null
                        ? formatQuantity(previewAfter, unit)
                        : formatQuantity(currentStock, unit)}
                    </span>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || activeItems.length === 0}
              className="min-h-11 min-w-32 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-500 active:bg-brand-700 disabled:opacity-50"
            >
              {submitting
                ? 'Saving…'
                : mode === 'stock_in'
                  ? 'Save Stock In'
                  : mode === 'waste'
                    ? 'Save Waste Log'
                    : 'Save Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
