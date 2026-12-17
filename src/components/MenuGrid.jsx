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
      <div className="@container sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/95 px-3 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3">
        <div
          className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
          role="tablist"
          aria-label="Menu categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => onSelectCategory('all')}
            className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeCategory === 'all'
                ? 'bg-stone-900 text-stone-50'
                : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 active:bg-stone-100'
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
                className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-stone-900 text-stone-50'
                    : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 active:bg-stone-100'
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
          aria-label={loading ? 'Refreshing menu' : 'Refresh menu'}
          title="Refresh menu"
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
          >
            <path
              fillRule="evenodd"
              d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
              clipRule="evenodd"
            />
          </svg>
          <span className="hidden @[520px]:inline">
            {loading ? 'Refreshing…' : 'Refresh menu'}
          </span>
        </button>
      </div>

      {error && (
        <div role="alert" className="mx-3 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 sm:mx-4">
          Could not refresh menu: {error}
        </div>
      )}

      <div className="@container flex-1 overflow-y-auto p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-4 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] docked:pb-4">
        <div className="grid grid-cols-1 gap-2.5 @[340px]:grid-cols-2 @[600px]:grid-cols-3 @[860px]:grid-cols-4 @[1160px]:grid-cols-5 sm:gap-3">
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
                className={`relative flex min-h-28 flex-col justify-between rounded-2xl border p-3 text-left transition sm:min-h-34 sm:p-4 ${
                  available
                    ? qtyInCart > 0
                      ? 'cursor-pointer border-amber-400/90 bg-amber-50/25 shadow-xs hover:border-amber-500 hover:shadow-sm active:scale-[0.98] active:bg-amber-50/50'
                      : 'cursor-pointer border-stone-200 bg-white shadow-xs hover:border-stone-300 hover:shadow-sm active:scale-[0.98] active:border-amber-500 active:bg-amber-50/40'
                    : 'cursor-not-allowed border-stone-200 bg-stone-100/80 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="line-clamp-2 text-sm font-bold leading-snug text-stone-900 sm:text-base">
                    {product.name}
                  </span>
                  {qtyInCart > 0 && (
                    <span
                      aria-label={`${qtyInCart} in order`}
                      className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-stone-900 tabular-nums"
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
                  <p className="mt-1 line-clamp-2 text-xs text-stone-600 sm:mt-1.5 sm:text-sm">
                    {product.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 sm:mt-4">
                  <span className="whitespace-nowrap text-sm font-bold text-stone-900 tabular-nums sm:text-base">
                    {isFrom ? `From ${peso(price)}` : peso(price)}
                  </span>
                  {optionHint && (
                    <span className="shrink-0 rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 sm:py-1 sm:text-xs">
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
