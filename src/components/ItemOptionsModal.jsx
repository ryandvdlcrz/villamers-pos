import { useEffect, useState } from 'react'
import { peso } from '../lib/format'
import {
  fromCentavos,
  getUnitPrice,
  makeLineKey,
  MAX_ITEM_QUANTITY,
  toCentavos,
} from '../lib/order'
import ProductImage from './ProductImage'

export default function ItemOptionsModal({
  product,
  cartItems = [],
  onAdd,
  onRemove,
  onClose,
}) {
  const variants = product.product_variants ?? []
  const modifiers = product.product_modifiers ?? []
  const requiresVariant = variants.length > 0
  const requiresModifier = modifiers.length > 0

  const [selectedVariantId, setSelectedVariantId] = useState(null)
  const [selectedModifierId, setSelectedModifierId] = useState(null)
  const [quantity, setQuantity] = useState(1)

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const selectedVariant = variants.find((v) => v.id === selectedVariantId) ?? null
  const selectedModifier = modifiers.find((m) => m.id === selectedModifierId) ?? null

  const missingVariant = requiresVariant && !selectedVariant
  const missingModifier = requiresModifier && !selectedModifier
  const canSubmit = !missingVariant && !missingModifier

  const selectedKey = canSubmit
    ? makeLineKey(product.id, selectedVariant?.id ?? null, selectedModifier?.id ?? null)
    : null
  const existingItem = selectedKey
    ? cartItems.find((item) => item.key === selectedKey) ?? null
    : null

  let buttonLabel = 'Add to Order'
  if (missingVariant && missingModifier) {
    buttonLabel = 'Select size & flavor'
  } else if (missingVariant) {
    buttonLabel = 'Select size'
  } else if (missingModifier) {
    buttonLabel = 'Select flavor'
  } else if (existingItem) {
    buttonLabel = 'Remove from Order'
  } else {
    const unitPrice = getUnitPrice(product, selectedVariant)
    const subtotal = fromCentavos(toCentavos(unitPrice) * quantity)
    buttonLabel = `Add to Order · ${peso(subtotal)}`
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    if (existingItem) {
      onRemove?.(existingItem.key)
    } else {
      onAdd(product, selectedVariant, selectedModifier, quantity)
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-options-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl md:max-w-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-stone-100 sm:h-16 sm:w-16">
              <ProductImage product={product} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0">
              <h2 id="item-options-title" className="text-lg font-bold text-stone-900 sm:text-xl">
                {product.name}
              </h2>
              {product.description && (
                <p className="mt-0.5 text-sm text-stone-600">{product.description}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-11 shrink-0 cursor-pointer rounded-xl px-3 text-sm font-semibold text-stone-600 hover:bg-stone-100 active:bg-stone-100"
          >
            Cancel
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:space-y-6 sm:px-6 sm:py-5">
          {requiresVariant && (
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                  Size / Option
                </h3>
                <span className="rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">
                  Required
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {variants.map((variant) => {
                  const selected = variant.id === selectedVariantId
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition ${
                        selected
                          ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600'
                          : 'border-stone-300 bg-white hover:bg-stone-50 active:bg-stone-100'
                      }`}
                    >
                      <span className="min-w-0 break-words text-sm font-semibold text-stone-900">
                        {variant.variant_name}
                      </span>
                      <span className="mt-0.5 text-sm font-bold text-stone-700 tabular-nums">
                        {peso(variant.price)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {requiresModifier && (
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                  Flavor
                </h3>
                <span className="rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">
                  Required
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {modifiers.map((modifier) => {
                  const selected = modifier.id === selectedModifierId
                  return (
                    <button
                      key={modifier.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedModifierId(modifier.id)}
                      className={`min-h-11 cursor-pointer rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                        selected
                          ? 'border-brand-600 bg-brand-50 text-stone-900 ring-2 ring-brand-600'
                          : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50 active:bg-stone-100'
                      }`}
                    >
                      {modifier.modifier_name}
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {existingItem ? (
            <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
              Already in order ({existingItem.quantity}×) — use + in Current Order to increase quantity.
            </section>
          ) : (
            <section className="flex items-center justify-between border-t border-stone-200 pt-4">
              <span className="text-sm font-bold uppercase tracking-wide text-stone-700">
                Quantity
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 hover:bg-stone-100 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <span className="min-w-8 text-center text-lg font-bold text-stone-900 tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={quantity >= MAX_ITEM_QUANTITY}
                  onClick={() => setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 hover:bg-stone-100 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </section>
          )}
        </div>

        <div className="border-t border-stone-200 bg-canvas/80 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className={`min-h-12 w-full cursor-pointer rounded-xl px-4 py-3 text-base font-bold disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 ${
              existingItem
                ? 'border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 active:bg-red-200'
                : 'bg-brand-600 text-white hover:bg-brand-500 active:bg-brand-700'
            }`}
          >
            {buttonLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
