import { useEffect, useRef, useState } from 'react'
import { peso } from '../lib/format'
import { MENU_CATEGORIES, validateMenuItemPayload } from '../lib/menu'
import ProductImage from './ProductImage'

function createLocalKey(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export default function MenuItemModal({
  open,
  product,
  onClose,
  onSave,
  onDelete,
}) {
  const isEditing = Boolean(product?.id)

  const [name, setName] = useState('')
  const [category, setCategory] = useState('pizza')
  const [basePrice, setBasePrice] = useState('')
  const [description, setDescription] = useState('')
  const [isAvailable, setIsAvailable] = useState(true)
  const [variants, setVariants] = useState([])
  const [modifiers, setModifiers] = useState([])
  const [newModifierName, setNewModifierName] = useState('')

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState('')

  const nameInputRef = useRef(null)
  const busy = saving || deleting

  useEffect(() => {
    if (!open) return
    setName(product?.name ?? '')
    setCategory(product?.category ?? 'pizza')
    setBasePrice(product?.base_price != null ? String(Number(product.base_price)) : '')
    setDescription(product?.description ?? '')
    setIsAvailable(product?.is_available !== false)
    setVariants(
      (product?.product_variants ?? []).map((v) => ({
        localKey: v.id || createLocalKey('var'),
        id: v.id ?? null,
        variant_name: v.variant_name ?? '',
        price: v.price != null ? String(Number(v.price)) : '',
      }))
    )
    setModifiers(
      (product?.product_modifiers ?? []).map((m) => ({
        localKey: m.id || createLocalKey('mod'),
        id: m.id ?? null,
        modifier_name: m.modifier_name ?? '',
      }))
    )
    setNewModifierName('')
    setSaving(false)
    setDeleting(false)
    setConfirmingDelete(false)
    setError('')
  }, [open, product])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => nameInputRef.current?.focus(), 40)
    return () => clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, busy, onClose])

  if (!open) return null

  const hasVariants = variants.length > 0
  const parsedVariantPrices = variants
    .map((v) => Number(v.price))
    .filter((n) => Number.isFinite(n) && n >= 0)
  const minVariantPrice =
    parsedVariantPrices.length > 0 ? Math.min(...parsedVariantPrices) : null

  function handleAddVariant() {
    setVariants((prev) => [
      ...prev,
      {
        localKey: createLocalKey('var'),
        id: null,
        variant_name: '',
        price: prev.length === 0 && basePrice.trim() !== '' ? basePrice : '',
      },
    ])
  }

  function handleUpdateVariant(localKey, field, value) {
    setVariants((prev) =>
      prev.map((row) => (row.localKey === localKey ? { ...row, [field]: value } : row))
    )
  }

  function handleRemoveVariant(localKey) {
    setVariants((prev) => prev.filter((row) => row.localKey !== localKey))
  }

  function handleAddModifier() {
    const trimmed = newModifierName.trim()
    if (!trimmed) return
    const duplicate = modifiers.some(
      (m) => m.modifier_name.trim().toLowerCase() === trimmed.toLowerCase()
    )
    if (duplicate) {
      setError(`Flavor "${trimmed}" is already added.`)
      return
    }
    setError('')
    setModifiers((prev) => [
      ...prev,
      {
        localKey: createLocalKey('mod'),
        id: null,
        modifier_name: trimmed,
      },
    ])
    setNewModifierName('')
  }

  function handleUpdateModifier(localKey, value) {
    setModifiers((prev) =>
      prev.map((row) => (row.localKey === localKey ? { ...row, modifier_name: value } : row))
    )
  }

  function handleRemoveModifier(localKey) {
    setModifiers((prev) => prev.filter((row) => row.localKey !== localKey))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return

    const payload = {
      id: product?.id ?? null,
      name,
      category,
      basePrice: hasVariants ? minVariantPrice ?? 0 : basePrice,
      description,
      isAvailable,
      variants: variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        variant_name: v.variant_name,
        price: v.price,
      })),
      modifiers: modifiers.map((m) => ({
        ...(m.id ? { id: m.id } : {}),
        modifier_name: m.modifier_name,
      })),
    }

    const validation = validateMenuItemPayload(payload)
    if (!validation.valid) {
      setError(validation.error)
      return
    }

    setSaving(true)
    setError('')
    const result = await onSave(payload)
    setSaving(false)

    if (result?.error) {
      setError(result.error)
      return
    }
    onClose()
  }

  async function handleDelete() {
    if (!isEditing || !onDelete || busy) return
    setDeleting(true)
    setError('')
    const result = await onDelete(product.id)
    setDeleting(false)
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
      aria-labelledby="menu-item-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-brand-600 bg-ink px-5 py-4 text-white sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white/10 ring-1 ring-white/15">
              <ProductImage
                product={{ name: name || product?.name || 'M' }}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                Menu Catalog
              </p>
              <h2 id="menu-item-modal-title" className="mt-0.5 truncate text-xl font-extrabold sm:text-2xl">
                {isEditing ? `Edit ${product.name}` : 'Add Menu Item'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-10 shrink-0 cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-white/15 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <label htmlFor="menu-item-name" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Item Name *
              </label>
              <input
                ref={nameInputRef}
                id="menu-item-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Truffle Mushroom or Potato Wedges"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Category
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1" role="group" aria-label="Menu category">
                  {MENU_CATEGORIES.map((cat) => {
                    const active = category === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(cat.id)}
                        className={`min-h-10 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition sm:text-sm ${
                          active
                            ? 'bg-ink text-white shadow-xs'
                            : 'text-stone-700 hover:bg-stone-200/70'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  POS Availability
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAvailable}
                  onClick={() => setIsAvailable((prev) => !prev)}
                  className={`mt-1.5 flex min-h-12 w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-sm font-bold transition ${
                    isAvailable
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-red-300 bg-red-50 text-red-800'
                  }`}
                >
                  <span>{isAvailable ? 'Available on POS' : 'Marked Sold Out'}</span>
                  <span
                    className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      isAvailable ? 'bg-emerald-600' : 'bg-red-600'
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        isAvailable ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>

            {!hasVariants && (
              <div>
                <label htmlFor="menu-item-price" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Price (₱) *
                </label>
                <input
                  id="menu-item-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  placeholder="0.00"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-bold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="menu-item-desc" className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Description
              </label>
              <textarea
                id="menu-item-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Toppings, serving details, or short note shown on POS…"
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            {/* Sizes / Variants */}
            <section className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Sizes / Options (Optional)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    {hasVariants
                      ? minVariantPrice !== null
                        ? `Base price auto-sets to lowest size: ${peso(minVariantPrice)}`
                        : 'Each size has its own price.'
                      : 'Add sizes or piece counts (e.g., Small 100g, 2 pieces).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddVariant}
                  className="min-h-9 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1 text-xs font-bold text-stone-800 hover:bg-stone-100"
                >
                  + Add Size
                </button>
              </div>

              {hasVariants && (
                <div className="mt-3 space-y-2">
                  {variants.map((variant, idx) => (
                    <div key={variant.localKey} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Size ${idx + 1} name`}
                        value={variant.variant_name}
                        onChange={(e) =>
                          handleUpdateVariant(variant.localKey, 'variant_name', e.target.value)
                        }
                        placeholder="Size (e.g., Regular 150g)"
                        className="min-h-10 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                      />
                      <div className="relative w-28 shrink-0 sm:w-32">
                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-stone-500">
                          ₱
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Size ${idx + 1} price`}
                          value={variant.price}
                          onChange={(e) =>
                            handleUpdateVariant(variant.localKey, 'price', e.target.value)
                          }
                          placeholder="0.00"
                          className="min-h-10 w-full rounded-xl border border-stone-300 bg-white py-1.5 pr-2.5 pl-6 text-sm font-bold text-stone-900 tabular-nums placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove size ${variant.variant_name || idx + 1}`}
                        onClick={() => handleRemoveVariant(variant.localKey)}
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-base font-bold text-stone-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Flavors / Modifiers */}
            <section className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Flavors (Optional)
                </h3>
                <p className="mt-0.5 text-[11px] text-stone-500">
                  Add selectable flavors required at checkout (e.g., Sour Cream, BBQ, Cheese).
                </p>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  aria-label="New flavor name"
                  value={newModifierName}
                  onChange={(e) => setNewModifierName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddModifier()
                    }
                  }}
                  placeholder="Type a flavor name and press Add…"
                  className="min-h-10 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddModifier}
                  className="min-h-10 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-bold text-stone-800 hover:bg-stone-100"
                >
                  + Add
                </button>
              </div>

              {modifiers.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  {modifiers.map((modifier, idx) => (
                    <div key={modifier.localKey} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Flavor ${idx + 1} name`}
                        value={modifier.modifier_name}
                        onChange={(e) => handleUpdateModifier(modifier.localKey, e.target.value)}
                        className="min-h-10 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-900 focus:border-brand-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={`Remove flavor ${modifier.modifier_name || idx + 1}`}
                        onClick={() => handleRemoveModifier(modifier.localKey)}
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-base font-bold text-stone-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            {isEditing && confirmingDelete ? (
              <div className="space-y-2.5">
                <p className="text-center text-sm font-semibold text-stone-800">
                  Delete "{product.name}" from the menu? Past sales history will be preserved.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingDelete(false)}
                    className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="min-h-11 cursor-pointer rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {isEditing && onDelete ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingDelete(true)}
                    className="min-h-11 cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    Delete Item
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
                    className="min-h-11 min-w-32 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-500 active:bg-brand-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Menu Item'}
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
