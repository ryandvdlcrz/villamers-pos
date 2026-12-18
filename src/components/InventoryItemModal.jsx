import { useEffect, useState } from 'react'
import { peso } from '../lib/format'
import {
  formatQuantity,
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  toNumber,
} from '../lib/inventory'

export default function InventoryItemModal({
  open,
  item,
  onClose,
  onSave,
  onSetActive,
}) {
  const isEditing = Boolean(item?.id)

  const [name, setName] = useState('')
  const [category, setCategory] = useState('dough_sauce')
  const [unit, setUnit] = useState('g')
  const [minStock, setMinStock] = useState('0')
  const [parStock, setParStock] = useState('')
  const [defaultSupplier, setDefaultSupplier] = useState('')
  const [initialStock, setInitialStock] = useState('0')
  const [initialTotalCost, setInitialTotalCost] = useState('')
  const [notes, setNotes] = useState('')

  const [saving, setSaving] = useState(false)
  const [togglingActive, setTogglingActive] = useState(false)
  const [confirmingArchive, setConfirmingArchive] = useState(false)
  const [error, setError] = useState('')

  const busy = saving || togglingActive

  useEffect(() => {
    if (!open) return
    setName(item?.name ?? '')
    setCategory(item?.category ?? 'dough_sauce')
    setUnit(item?.unit ?? 'g')
    setMinStock(item ? String(toNumber(item.min_stock, 0)) : '0')
    setParStock(item?.par_stock != null ? String(toNumber(item.par_stock, 0)) : '')
    setDefaultSupplier(item?.default_supplier ?? '')
    setInitialStock('0')
    setInitialTotalCost('')
    setNotes(item?.notes ?? '')
    setSaving(false)
    setTogglingActive(false)
    setConfirmingArchive(false)
    setError('')
  }, [open, item])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, busy, onClose])

  if (!open) return null

  const parsedInitial = toNumber(initialStock, 0)
  const parsedInitialCost =
    initialTotalCost.trim() === '' ? null : Number(initialTotalCost)
  const hasOpeningCostPreview =
    !isEditing &&
    parsedInitial > 0 &&
    parsedInitialCost != null &&
    Number.isFinite(parsedInitialCost) &&
    parsedInitialCost >= 0

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Item name is required.')
      return
    }

    const minVal = minStock.trim() === '' ? 0 : Number(minStock)
    if (!Number.isFinite(minVal) || minVal < 0) {
      setError('Low-stock alert threshold must be 0 or greater.')
      return
    }

    const parVal = parStock.trim() === '' ? null : Number(parStock)
    if (parVal !== null && (!Number.isFinite(parVal) || parVal < 0)) {
      setError('Par / target stock must be 0 or greater.')
      return
    }

    let openVal = 0
    let openCostVal = null
    if (!isEditing) {
      openVal = initialStock.trim() === '' ? 0 : Number(initialStock)
      if (!Number.isFinite(openVal) || openVal < 0) {
        setError('Opening stock must be 0 or greater.')
        return
      }
      if (openVal > 0 && initialTotalCost.trim() !== '') {
        openCostVal = Number(initialTotalCost)
        if (!Number.isFinite(openCostVal) || openCostVal < 0) {
          setError('Opening total cost must be 0 or greater.')
          return
        }
      }
    }

    setSaving(true)
    setError('')
    const result = await onSave({
      id: item?.id ?? null,
      name: trimmedName,
      category,
      unit,
      minStock: minVal,
      parStock: parVal,
      defaultSupplier,
      notes,
      initialStock: openVal,
      initialTotalCost: openCostVal,
    })
    setSaving(false)

    if (result?.error) {
      setError(result.error)
      return
    }
    onClose()
  }

  async function handleToggleActive() {
    if (!isEditing || !onSetActive || busy) return
    const nextActive = item.is_active === false
    setTogglingActive(true)
    setError('')
    const result = await onSetActive(item.id, nextActive)
    setTogglingActive(false)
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
        if (!busy) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-item-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="border-b-2 border-brand-600 bg-ink px-5 py-4 text-white sm:px-6 sm:py-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
            Inventory Catalog
          </p>
          <h2 id="inventory-item-modal-title" className="mt-1 text-xl font-extrabold sm:text-2xl">
            {isEditing ? `Edit ${item.name}` : 'Add Inventory Item'}
          </h2>
          {isEditing && (
            <p className="mt-1.5 text-xs text-stone-300 tabular-nums">
              Current stock:{' '}
              <span className="font-bold text-white">
                {formatQuantity(item.current_stock, item.unit)}
              </span>{' '}
              · Use Stock In / Waste / Adjust to change quantity.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <label htmlFor="inv-item-name" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Item Name *
              </label>
              <input
                id="inv-item-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mozzarella Cheese"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-item-category" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Category
                </label>
                <select
                  id="inv-item-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 min-h-11 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-900 focus:border-brand-600 focus:outline-none"
                >
                  {INVENTORY_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="inv-item-unit" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Tracking Unit
                </label>
                <select
                  id="inv-item-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="mt-1.5 min-h-11 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-900 focus:border-brand-600 focus:outline-none"
                >
                  {INVENTORY_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-item-min" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Low-Stock Alert ({unit})
                </label>
                <input
                  id="inv-item-min"
                  type="number"
                  step="any"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="inv-item-par" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Par / Target Stock ({unit})
                </label>
                <input
                  id="inv-item-par"
                  type="number"
                  step="any"
                  min="0"
                  value={parStock}
                  onChange={(e) => setParStock(e.target.value)}
                  placeholder="Optional"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inv-item-supplier" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Default Supplier
              </label>
              <input
                id="inv-item-supplier"
                type="text"
                value={defaultSupplier}
                onChange={(e) => setDefaultSupplier(e.target.value)}
                placeholder="Optional (e.g., S&R, Public Market, Bakery Supplier)"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            {!isEditing && (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Opening Stock (Optional)
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="inv-item-opening" className="block text-xs font-semibold text-stone-700">
                      Initial Quantity ({unit})
                    </label>
                    <input
                      id="inv-item-opening"
                      type="number"
                      step="any"
                      min="0"
                      value={initialStock}
                      onChange={(e) => setInitialStock(e.target.value)}
                      className="mt-1 min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold text-stone-900 tabular-nums focus:border-brand-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-item-opening-cost" className="block text-xs font-semibold text-stone-700">
                      Total Value (₱)
                    </label>
                    <input
                      id="inv-item-opening-cost"
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={parsedInitial <= 0}
                      value={initialTotalCost}
                      onChange={(e) => setInitialTotalCost(e.target.value)}
                      placeholder="Optional"
                      className="mt-1 min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold text-stone-900 tabular-nums placeholder:text-stone-400 disabled:bg-stone-100 disabled:text-stone-400 focus:border-brand-600 focus:outline-none"
                    />
                  </div>
                </div>
                {hasOpeningCostPreview && (
                  <p className="mt-2 text-xs font-medium text-stone-600 tabular-nums">
                    Unit cost: {peso(parsedInitialCost / parsedInitial)} / {unit}
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="inv-item-notes" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Notes
              </label>
              <textarea
                id="inv-item-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Pack size, storage location, or prep notes…"
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            {isEditing && confirmingArchive ? (
              <div className="space-y-2.5">
                <p className="text-center text-sm font-semibold text-stone-800">
                  {item.is_active === false
                    ? `Restore "${item.name}" to active inventory?`
                    : `Archive "${item.name}"? Movement history will be preserved.`}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingArchive(false)}
                    className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleToggleActive}
                    className={`min-h-11 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 ${
                      item.is_active === false
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {togglingActive
                      ? 'Updating…'
                      : item.is_active === false
                        ? 'Confirm Restore'
                        : 'Confirm Archive'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {isEditing && onSetActive ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingArchive(true)}
                    className={`min-h-11 cursor-pointer rounded-xl border px-3.5 py-2.5 text-sm font-bold disabled:opacity-50 ${
                      item.is_active === false
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {item.is_active === false ? 'Restore Item' : 'Archive Item'}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onClose}
                    className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-11 min-w-28 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-500 active:bg-brand-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Item'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
