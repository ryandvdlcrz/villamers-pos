import { peso } from '../lib/format'
import { CATEGORY_LABEL, getDisplayPrice } from '../lib/order'

function getOptionHint(product) {
  const hasVariants = (product.product_variants?.length ?? 0) > 0
  const hasModifiers = (product.product_modifiers?.length ?? 0) > 0
  if (hasVariants && hasModifiers) return 'Sizes & Flavors'
  if (hasVariants) return 'Sizes'
  if (hasModifiers) return 'Flavors'
  return null
}

export default function MenuGrid({
  products,
  loading,
  error,
  reload,
  selectedCategory,
  onSelectCategory,
  productQuantities,
  onSelectProduct,
}) {
  if (loading && products.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-base font-medium text-stone-600">Loading menu…</p>
      </div>
    )
  }

  if (error && products.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <p role="alert" className="font-medium text-red-700">
          Could not load the menu: {error}
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-4 min-h-11 rounded-xl bg-amber-500 px-5 py-2.5 font-bold text-stone-900 active:bg-amber-600"
        >
          Try again
        </button>
      </div>
    )
  }

  if (products.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <p className="text-base font-medium text-stone-600">No menu items found.</p>
        <button
          type="button"
          onClick={reload}
          className="mt-4 min-h-11 rounded-xl border border-stone-300 bg-white px-5 py-2.5 font-semibold text-stone-800 active:bg-stone-100"
        >
          Refresh menu
        </button>
      </div>
    )
  }

  const categories = [...new Set(products.map((p) => p.category))]
  const activeCategory =
    selectedCategory === 'all' || categories.includes(selectedCategory) ? selectedCategory : 'all'
  const visibleProducts =
    activeCategory === 'all' ? products : products.filter((p) => p.category === activeCategory)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Menu categories">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => onSelectCategory('all')}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeCategory === 'all'
                ? 'bg-stone-900 text-stone-50'
                : 'border border-stone-300 bg-white text-stone-700 active:bg-stone-100'
            }`}
          >
            All ({products.length})
          </button>
          {categories.map((cat) => {
            const count = products.filter((p) => p.category === cat).length
            const selected = activeCategory === cat
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectCategory(cat)}
                className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-stone-900 text-stone-50'
                    : 'border border-stone-300 bg-white text-stone-700 active:bg-stone-100'
                }`}
              >
                {CATEGORY_LABEL[cat] ?? cat} ({count})
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="min-h-11 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh menu'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          Could not refresh menu: {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 pb-24 md:pb-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {visibleProducts.map((product) => {
            const { price, isFrom } = getDisplayPrice(product)
            const qtyInCart = productQuantities[product.id] ?? 0
            const optionHint = getOptionHint(product)
            const available = product.is_available !== false

            return (
              <button
                key={product.id}
                type="button"
                disabled={!available}
                onClick={() => onSelectProduct(product)}
                className={`relative flex min-h-32 flex-col justify-between rounded-2xl border p-4 text-left transition ${
                  available
                    ? 'border-stone-200 bg-white shadow-xs active:scale-[0.98] active:border-amber-500 active:bg-amber-50/40'
                    : 'cursor-not-allowed border-stone-200 bg-stone-100/80 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-base font-bold leading-snug text-stone-900">
                    {product.name}
                  </span>
                  {qtyInCart > 0 && (
                    <span
                      aria-label={`${qtyInCart} in order`}
                      className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-stone-900"
                    >
                      {qtyInCart}
                    </span>
                  )}
                  {!available && (
                    <span className="shrink-0 rounded-full bg-stone-300 px-2.5 py-0.5 text-xs font-semibold text-stone-800">
                      Sold out
                    </span>
                  )}
                </div>

                {product.description && (
                  <p className="mt-1.5 line-clamp-2 text-sm text-stone-600">
                    {product.description}
                  </p>
                )}

                <div className="mt-4 flex items-end justify-between gap-2">
                  <span className="text-base font-bold text-stone-900">
                    {isFrom ? `From ${peso(price)}` : peso(price)}
                  </span>
                  {optionHint && (
                    <span className="rounded-lg bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600">
                      {optionHint}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
