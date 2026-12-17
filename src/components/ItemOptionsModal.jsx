import { useEffect, useState } from 'react'
import { peso } from '../lib/format'
import {
  fromCentavos,
  getUnitPrice,
  MAX_ITEM_QUANTITY,
  toCentavos,
} from '../lib/order'

export default function ItemOptionsModal({ product, onAdd, onClose }) {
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

  let buttonLabel = 'Add to Order'
  if (missingVariant && missingModifier) {
    buttonLabel = 'Select size & flavor'
  } else if (missingVariant) {
    buttonLabel = 'Select size'
  } else if (missingModifier) {
    buttonLabel = 'Select flavor'
  } else {
    const unitPrice = getUnitPrice(product, selectedVariant)
    const subtotal = fromCentavos(toCentavos(unitPrice) * quantity)
    buttonLabel = `Add to Order · ${peso(subtotal)}`
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    onAdd(product, selectedVariant, selectedModifier, quantity)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-options-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-6 py-4">
          <div>
            <h2 id="item-options-title" className="text-xl font-bold text-stone-900">
              {product.name}
            </h2>
            {product.description && (
              <p className="mt-0.5 text-sm text-stone-600">{product.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-11 rounded-xl px-3 text-sm font-semibold text-stone-600 active:bg-stone-100"
          >
            Cancel
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {requiresVariant && (
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                  Size / Option
                </h3>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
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
                      className={`flex min-h-14 flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition ${
                        selected
                          ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500'
                          : 'border-stone-300 bg-white active:bg-stone-100'
                      }`}
                    >
                      <span className="text-sm font-semibold text-stone-900">
                        {variant.variant_name}
                      </span>
                      <span className="mt-0.5 text-sm font-bold text-stone-700">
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
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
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
                      className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                        selected
                          ? 'border-amber-500 bg-amber-50 text-stone-900 ring-2 ring-amber-500'
                          : 'border-stone-300 bg-white text-stone-800 active:bg-stone-100'
                      }`}
                    >
                      {modifier.modifier_name}
                    </button>
                  )
                })}
              </div>
            </section>
          )}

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
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 active:bg-stone-100 disabled:opacity-40"
              >
                −
              </button>
              <span className="min-w-8 text-center text-lg font-bold text-stone-900">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= MAX_ITEM_QUANTITY}
                onClick={() => setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-white text-lg font-bold text-stone-800 active:bg-stone-100 disabled:opacity-40"
              >
                +
              </button>
            </div>
          </section>
        </div>

        <div className="border-t border-stone-200 bg-stone-50 px-6 py-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-12 w-full rounded-xl bg-amber-500 px-4 py-3 text-base font-bold text-stone-900 active:bg-amber-600 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {buttonLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
