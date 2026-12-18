import { useEffect, useMemo, useState } from 'react'
import { peso } from '../lib/format'
import {
  AVAILABILITY_FILTERS,
  filterMenuProducts,
  MENU_CATEGORIES,
  MENU_CATEGORY_MAP,
} from '../lib/menu'
import { getDisplayPrice } from '../lib/order'
import ProductImage from './ProductImage'

export default function MenuManagerPanel({
  menu,
  summary,
  onAddProduct,
  onEditProduct,
}) {
  const {
    products,
    loading,
    error,
    realtimeStatus,
    needsMigration,
    togglingIds,
    bulkBusy,
    reload,
    toggleAvailability,
    setAvailability,
  } = menu

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const [feedback, setFeedback] = useState(null)

  const filteredProducts = useMemo(
    () =>
      filterMenuProducts(products, {
        search,
        category: categoryFilter,
        availability: availabilityFilter,
      }),
    [products, search, categoryFilter, availabilityFilter]
  )

  useEffect(() => {
    if (!feedback) return undefined
    const timer = setTimeout(() => setFeedback(null), 6000)
    return () => clearTimeout(timer)
  }, [feedback])

  const hasFilters =
    Boolean(search.trim()) || categoryFilter !== 'all' || availabilityFilter !== 'all'

  async function handleSingleToggle(product) {
    const nextAvailable = product.is_available === false
    const result = await toggleAvailability(product.id, nextAvailable)
    if (result?.error) {
      setFeedback({ tone: 'error', message: result.error, undo: null })
      return
    }
    setFeedback({
      tone: 'success',
      message: nextAvailable
        ? `${product.name} is back in stock — synced to POS.`
        : `${product.name} marked Sold Out — synced to POS.`,
      undo: { ids: [product.id], nextAvailable: !nextAvailable },
    })
  }

  async function handleBulkCategory(categoryId, nextAvailable, label) {
    const targetIds = products
      .filter(
        (p) =>
          p.category === categoryId &&
          (nextAvailable ? p.is_available === false : p.is_available !== false)
      )
      .map((p) => p.id)

    if (targetIds.length === 0) return
    const result = await setAvailability(targetIds, nextAvailable, { isBulk: true })
    if (result?.error) {
      setFeedback({ tone: 'error', message: result.error, undo: null })
      return
    }
    setFeedback({
      tone: 'success',
      message: `${label} (${targetIds.length}) — synced to POS.`,
      undo: { ids: targetIds, nextAvailable: !nextAvailable },
    })
  }

  async function handleRestoreAllSoldOut() {
    const soldOutIds = products
      .filter((p) => p.is_available === false)
      .map((p) => p.id)

    if (soldOutIds.length === 0) return
    const result = await setAvailability(soldOutIds, true, { isBulk: true })
    if (result?.error) {
      setFeedback({ tone: 'error', message: result.error, undo: null })
      return
    }
    setFeedback({
      tone: 'success',
      message: `Restored ${soldOutIds.length} sold-out ${soldOutIds.length === 1 ? 'item' : 'items'} — synced to POS.`,
      undo: { ids: soldOutIds, nextAvailable: false },
    })
  }

  async function handleUndo() {
    if (!feedback?.undo) return
    const { ids, nextAvailable } = feedback.undo
    setFeedback(null)
    const result = await setAvailability(ids, nextAvailable, { isBulk: ids.length > 1 })
    if (result?.error) {
      setFeedback({ tone: 'error', message: result.error, undo: null })
    }
  }

  if (loading && products.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <p className="text-base font-medium text-stone-600">Loading menu…</p>
      </div>
    )
  }

  if (error && products.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
        <p role="alert" className="font-medium text-red-700">
          Could not load menu: {error}
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-4 min-h-11 cursor-pointer rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-3 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5 lg:min-h-0 lg:overflow-hidden lg:pb-3.5">
      {needsMigration && (
        <div className="shrink-0 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 sm:text-sm">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold">
            supabase/migrations/20260105_menu_management.sql
          </code>{' '}
          in your Supabase SQL Editor to enable instant Realtime POS sync and transactional menu updates.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          Could not refresh menu: {error}
        </div>
      )}

      {/* Row 1: 4 Compact KPI Cards */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Menu Items
          </p>
          <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
            {summary.totalCount}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 tabular-nums sm:text-xs">
            {summary.pizzaCount} Pizzas · {summary.sidesCount} Sides
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setAvailabilityFilter((prev) => (prev === 'available' ? 'all' : 'available'))
          }
          className={`cursor-pointer rounded-2xl border p-3 text-left shadow-xs transition-colors sm:p-3.5 ${
            availabilityFilter === 'available'
              ? 'border-emerald-400 bg-emerald-50/70'
              : 'border-stone-200/90 bg-white hover:bg-stone-50'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Available on POS
          </p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums sm:text-2xl">
            {summary.availableCount}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 sm:text-xs">
            {availabilityFilter === 'available'
              ? 'Showing available · tap to clear'
              : 'Orderable by cashiers'}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setAvailabilityFilter((prev) => (prev === 'sold_out' ? 'all' : 'sold_out'))
          }
          className={`cursor-pointer rounded-2xl border p-3 text-left shadow-xs transition-colors sm:p-3.5 ${
            availabilityFilter === 'sold_out'
              ? 'border-red-400 bg-red-50/70'
              : summary.soldOutCount > 0
                ? 'border-red-200 bg-white hover:bg-red-50/40'
                : 'border-stone-200/90 bg-white hover:bg-stone-50'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Sold Out
          </p>
          <p
            className={`mt-1 text-xl font-extrabold tabular-nums sm:text-2xl ${
              summary.soldOutCount > 0 ? 'text-red-700' : 'text-stone-900'
            }`}
          >
            {summary.soldOutCount}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-stone-500 sm:text-xs">
            {availabilityFilter === 'sold_out'
              ? 'Showing sold out · tap to clear'
              : summary.soldOutCount > 0
                ? 'Locked on cashier register'
                : 'All items in stock'}
          </p>
        </button>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs sm:p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            With Sizes / Flavors
          </p>
          <p className="mt-1 text-xl font-extrabold text-stone-900 tabular-nums sm:text-2xl">
            {summary.withOptionsCount}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 sm:text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                realtimeStatus === 'live' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
              }`}
            />
            <span>POS Sync: {realtimeStatus === 'live' ? 'Live' : 'Syncing…'}</span>
          </p>
        </div>
      </div>

      {/* Kitchen Quick Sold-Out Shortcuts */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white px-3.5 py-2.5 shadow-xs sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
            Kitchen Quick Actions:
          </span>

          {summary.pizzaAvailableCount > 0 ? (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkCategory('pizza', false, 'Marked all pizzas Sold Out')}
              className="min-h-9 cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Mark All Pizzas Sold Out (Out of Dough)
            </button>
          ) : (
            summary.pizzaCount > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkCategory('pizza', true, 'Restored all pizzas')}
                className="min-h-9 cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Restore All Pizzas
              </button>
            )
          )}

          {summary.sidesAvailableCount > 0 ? (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkCategory('sides', false, 'Marked all sides Sold Out')}
              className="min-h-9 cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Mark All Sides Sold Out
            </button>
          ) : (
            summary.sidesCount > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkCategory('sides', true, 'Restored all sides')}
                className="min-h-9 cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Restore All Sides
              </button>
            )
          )}

          {summary.soldOutCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleRestoreAllSoldOut}
              className="min-h-9 cursor-pointer rounded-xl bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Restore All Sold Out ({summary.soldOutCount})
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onAddProduct}
          className="min-h-9 shrink-0 cursor-pointer rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-brand-500 active:bg-brand-700 sm:hidden"
        >
          + Add Menu Item
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2 text-xs font-bold sm:text-sm ${
            feedback.tone === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span>{feedback.message}</span>
          <div className="flex items-center gap-2">
            {feedback.undo && (
              <button
                type="button"
                onClick={handleUndo}
                className="cursor-pointer rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Catalog Card */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        <div className="flex shrink-0 flex-col gap-2.5 border-b border-stone-200/80 bg-stone-50/70 px-3.5 py-3 sm:px-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <label htmlFor="menu-manager-search" className="sr-only">
                Search menu items
              </label>
              <input
                id="menu-manager-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, description, size, or flavor…"
                className="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-sm text-stone-900 placeholder:text-stone-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    categoryFilter === 'all'
                      ? 'border-ink bg-ink text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  All ({products.length})
                </button>
                {MENU_CATEGORIES.map((cat) => {
                  const active = categoryFilter === cat.id
                  const count = products.filter((p) => p.category === cat.id).length
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  )
                })}
              </div>

              <div className="h-5 w-px bg-stone-200 hidden sm:block" />

              <div className="flex items-center gap-1">
                {AVAILABILITY_FILTERS.map((pill) => {
                  const active = availabilityFilter === pill.id
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setAvailabilityFilter(pill.id)}
                      className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {pill.label}
                    </button>
                  )
                })}
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setCategoryFilter('all')
                    setAvailabilityFilter('all')
                  }}
                  className="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="flex min-h-56 flex-1 flex-col items-center justify-center px-4 py-10 text-center">
            <p className="text-sm font-semibold text-stone-700">
              {products.length === 0
                ? 'No menu items added yet.'
                : 'No menu items match the current filters.'}
            </p>
            {products.length === 0 ? (
              <button
                type="button"
                onClick={onAddProduct}
                className="mt-3 min-h-10 cursor-pointer rounded-xl bg-brand-600 px-4 text-xs font-bold text-white hover:bg-brand-500"
              >
                + Add First Menu Item
              </button>
            ) : hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setCategoryFilter('all')
                  setAvailabilityFilter('all')
                }}
                className="mt-3 min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-800 hover:bg-stone-50"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => {
                const available = product.is_available !== false
                const isToggling = bulkBusy || togglingIds.has(product.id)
                const catMeta = MENU_CATEGORY_MAP[product.category] ?? MENU_CATEGORIES[0]
                const variants = product.product_variants ?? []
                const modifiers = product.product_modifiers ?? []
                const { price, isFrom } = getDisplayPrice(product)

                return (
                  <article
                    key={product.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                      available
                        ? 'border-stone-200/90 bg-white shadow-xs'
                        : 'border-red-200 bg-red-50/35'
                    }`}
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                          <ProductImage
                            product={product}
                            className={`h-full w-full object-cover ${available ? '' : 'grayscale opacity-75'}`}
                          />
                          {!available && (
                            <span className="absolute inset-x-1 bottom-1 rounded-md bg-stone-900/85 px-1.5 py-0.5 text-center text-[10px] font-extrabold uppercase tracking-wider text-white">
                              Sold Out
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${catMeta.badge}`}
                            >
                              {catMeta.label}
                            </span>
                            <span className="text-sm font-extrabold text-stone-900 tabular-nums">
                              {isFrom ? `From ${peso(price)}` : peso(price)}
                            </span>
                          </div>

                          <h3 className="mt-1 truncate text-base font-extrabold text-stone-900">
                            {product.name}
                          </h3>
                          {product.description && (
                            <p className="mt-0.5 line-clamp-2 text-xs text-stone-600">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {(variants.length > 0 || modifiers.length > 0) && (
                        <div className="mt-3 space-y-1.5 border-t border-stone-100 pt-2.5">
                          {variants.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                                Sizes:
                              </span>
                              {variants.map((v) => (
                                <span
                                  key={v.id}
                                  className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-semibold text-stone-800 tabular-nums"
                                >
                                  {v.variant_name} · {peso(v.price)}
                                </span>
                              ))}
                            </div>
                          )}

                          {modifiers.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                                Flavors:
                              </span>
                              {modifiers.map((m) => (
                                <span
                                  key={m.id}
                                  className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700"
                                >
                                  {m.modifier_name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={available}
                        aria-label={`${product.name} availability`}
                        disabled={isToggling}
                        onClick={() => handleSingleToggle(product)}
                        className={`flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${
                          available
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                        }`}
                      >
                        <span>
                          {isToggling
                            ? 'Updating…'
                            : available
                              ? 'Available on POS'
                              : 'Sold Out (Tap to Restore)'}
                        </span>
                        <span
                          className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            available ? 'bg-emerald-600' : 'bg-white/30'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                              available ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditProduct(product)}
                        className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-50 sm:text-sm"
                      >
                        Edit
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
