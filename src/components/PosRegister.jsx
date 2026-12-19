import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { peso } from '../lib/format'
import { buildCreateOrderArgs, ORDER_TYPE_LABEL } from '../lib/order'
import { useMenu } from '../hooks/useMenu'
import { useCart } from '../hooks/useCart'
import MenuGrid from './MenuGrid'
import CartPanel from './CartPanel'
import ItemOptionsModal from './ItemOptionsModal'
import CheckoutModal from './CheckoutModal'
import OrderConfirmationModal from './OrderConfirmationModal'

const DOCKED_MEDIA_QUERY = '(min-width: 768px) and (min-height: 500px)'

export default function PosRegister() {
  const {
    products,
    loading,
    refreshing,
    error,
    realtimeStatus,
    hasLoaded,
    reload,
  } = useMenu()
  const {
    items,
    orderType,
    setOrderType,
    notes,
    setNotes,
    addItem,
    toggleItem,
    setQuantity,
    removeItem,
    removeUnavailableItems,
    syncWithMenu,
    clearCart,
    itemCount,
    total,
    totalCents,
    unavailableCount,
    productQuantities,
  } = useCart()

  const [selectedCategory, setSelectedCategory] = useState('pizza')
  const [optionProductId, setOptionProductId] = useState(null)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [confirmedOrder, setConfirmedOrder] = useState(null)
  const [liveNotice, setLiveNotice] = useState(null)

  const submittingRef = useRef(false)
  const prevProductsRef = useRef(null)

  const optionProduct = useMemo(
    () => products.find((p) => p.id === optionProductId) ?? null,
    [products, optionProductId]
  )

  useEffect(() => {
    if (!hasLoaded) return

    syncWithMenu(products)

    if (optionProductId) {
      const currentOption = products.find((p) => p.id === optionProductId)
      if (!currentOption || currentOption.is_available === false) {
        setOptionProductId(null)
        if (currentOption) {
          setLiveNotice({
            tone: 'warning',
            message: `${currentOption.name} was just marked Sold Out.`,
          })
        } else {
          setLiveNotice({
            tone: 'warning',
            message: 'That menu item was just removed by the owner.',
          })
        }
      }
    }

    const prevList = prevProductsRef.current
    if (prevList) {
      const prevById = new Map(prevList.map((p) => [p.id, p]))
      const newlySoldOut = []
      const newlyRestored = []

      for (const product of products) {
        const prev = prevById.get(product.id)
        if (!prev) continue
        const wasAvailable = prev.is_available !== false
        const isAvailable = product.is_available !== false
        if (wasAvailable && !isAvailable) {
          newlySoldOut.push(product.name)
        } else if (!wasAvailable && isAvailable) {
          newlyRestored.push(product.name)
        }
      }

      if (newlySoldOut.length > 0) {
        const message =
          newlySoldOut.length === 1
            ? `${newlySoldOut[0]} marked Sold Out`
            : `${newlySoldOut.length} items marked Sold Out`
        setLiveNotice({ tone: 'warning', message })
      } else if (newlyRestored.length > 0) {
        const message =
          newlyRestored.length === 1
            ? `${newlyRestored[0]} is back in stock`
            : `${newlyRestored.length} items are back in stock`
        setLiveNotice({ tone: 'info', message })
      }
    }

    prevProductsRef.current = products
  }, [hasLoaded, optionProductId, products, syncWithMenu])

  useEffect(() => {
    if (!liveNotice) return undefined
    const timer = setTimeout(() => setLiveNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [liveNotice])

  useEffect(() => {
    const media = window.matchMedia(DOCKED_MEDIA_QUERY)
    const syncDocked = () => {
      if (media.matches) setMobileCartOpen(false)
    }
    syncDocked()
    media.addEventListener('change', syncDocked)
    return () => media.removeEventListener('change', syncDocked)
  }, [])

  useEffect(() => {
    if (!mobileCartOpen || optionProduct || checkoutOpen || confirmedOrder) return
    function handleKeyDown(e) {
      if (e.key === 'Escape') setMobileCartOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileCartOpen, optionProduct, checkoutOpen, confirmedOrder])

  function handleSelectProduct(product) {
    if (product.is_available === false) return
    const hasOptions =
      (product.product_variants?.length ?? 0) > 0 ||
      (product.product_modifiers?.length ?? 0) > 0
    if (hasOptions) {
      setOptionProductId(product.id)
    } else {
      toggleItem(product)
    }
  }

  function openCheckout() {
    if (items.length === 0 || unavailableCount > 0) return
    setCheckoutError('')
    setCheckoutOpen(true)
  }

  async function handlePlaceOrder({ paymentMethod, amountTendered, paymentReference }) {
    if (submittingRef.current) return
    if (unavailableCount > 0) {
      setCheckoutError('Remove sold-out or unavailable items before placing the order.')
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    setCheckoutError('')

    const args = buildCreateOrderArgs({
      orderType,
      paymentMethod,
      items,
      notes,
      amountTendered,
      paymentReference,
    })

    const snapshotItems = items.map((item) => ({ ...item }))
    const snapshotOrderType = orderType
    const snapshotNotes = args.p_notes
    const snapshotReference = args.p_payment_reference

    try {
      const { data, error: rpcError } = await supabase.rpc('create_order', args)
      if (rpcError) {
        const message = rpcError.message || 'Could not place order. Please try again.'
        setCheckoutError(message)
        if (/unavailable|not found|required/i.test(message)) {
          reload()
        }
        return
      }

      clearCart()
      setCheckoutOpen(false)
      setMobileCartOpen(false)
      setConfirmedOrder({
        orderId: data.order_id,
        ticketNumber: data.ticket_number,
        totalAmount: data.total_amount,
        amountTendered: data.amount_tendered,
        changeAmount: data.change_amount,
        orderType: snapshotOrderType,
        paymentMethod,
        paymentReference: snapshotReference,
        notes: snapshotNotes,
        items: snapshotItems,
      })
    } catch {
      setCheckoutError('Network error while placing order. Please try again.')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  function renderCartPanel({ isDrawer = false } = {}) {
    return (
      <CartPanel
        items={items}
        orderType={orderType}
        onOrderTypeChange={setOrderType}
        notes={notes}
        onNotesChange={setNotes}
        itemCount={itemCount}
        total={total}
        unavailableCount={unavailableCount}
        onSetQuantity={setQuantity}
        onRemoveItem={removeItem}
        onRemoveUnavailable={removeUnavailableItems}
        onClear={clearCart}
        onCheckout={openCheckout}
        isDrawer={isDrawer}
        onCloseMobile={isDrawer ? () => setMobileCartOpen(false) : undefined}
      />
    )
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col docked:flex-row">
      <section className="min-h-0 flex-1 overflow-hidden">
        <MenuGrid
          products={products}
          loading={loading}
          refreshing={refreshing}
          error={error}
          realtimeStatus={realtimeStatus}
          liveNotice={liveNotice}
          onDismissLiveNotice={() => setLiveNotice(null)}
          reload={reload}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          productQuantities={productQuantities}
          onSelectProduct={handleSelectProduct}
        />
      </section>

      <div className="hidden min-h-0 w-[300px] shrink-0 border-l border-stone-200/90 shadow-xs docked:flex docked:flex-col lg:w-[340px] xl:w-[380px] 2xl:w-[400px]">
        {renderCartPanel({ isDrawer: false })}
      </div>

      {/* Mobile & small-tablet sticky bottom order bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] shadow-lg backdrop-blur-sm sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] docked:hidden">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-brand-600 px-3.5 py-2.5 font-bold text-white shadow-xs hover:bg-brand-500 active:bg-brand-700 sm:px-4 sm:py-3"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand-700 tabular-nums">
              {itemCount}
            </span>
            <span className="truncate text-sm font-bold sm:text-base">View Order</span>
            <span className="hidden min-[360px]:inline-flex shrink-0 rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">
              {ORDER_TYPE_LABEL[orderType]}
            </span>
          </span>
          <span className="shrink-0 text-base font-extrabold tabular-nums sm:text-lg">
            {peso(total)}
          </span>
        </button>
      </div>

      {/* Mobile & small-tablet cart drawer */}
      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-stone-900/50 backdrop-blur-[1px] docked:hidden"
          onClick={() => setMobileCartOpen(false)}
        >
          <div
            className="flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-md"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Current order"
          >
            {renderCartPanel({ isDrawer: true })}
          </div>
        </div>
      )}

      {optionProduct && (
        <ItemOptionsModal
          product={optionProduct}
          cartItems={items}
          onAdd={addItem}
          onRemove={removeItem}
          onClose={() => setOptionProductId(null)}
        />
      )}

      {checkoutOpen && (
        <CheckoutModal
          items={items}
          orderType={orderType}
          notes={notes}
          total={total}
          totalCents={totalCents}
          submitting={submitting}
          error={checkoutError}
          onConfirm={handlePlaceOrder}
          onClose={() => {
            if (!submitting) setCheckoutOpen(false)
          }}
        />
      )}

      {confirmedOrder && (
        <OrderConfirmationModal
          order={confirmedOrder}
          onDone={() => setConfirmedOrder(null)}
        />
      )}
    </div>
  )
}
