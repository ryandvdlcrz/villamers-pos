import { useRef, useState } from 'react'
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

export default function PosRegister() {
  const { products, loading, error, reload } = useMenu()
  const {
    items,
    orderType,
    setOrderType,
    notes,
    setNotes,
    addItem,
    setQuantity,
    removeItem,
    clearCart,
    itemCount,
    total,
    totalCents,
    productQuantities,
  } = useCart()

  const [selectedCategory, setSelectedCategory] = useState('all')
  const [optionProduct, setOptionProduct] = useState(null)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [confirmedOrder, setConfirmedOrder] = useState(null)

  const submittingRef = useRef(false)

  function handleSelectProduct(product) {
    if (product.is_available === false) return
    const hasOptions =
      (product.product_variants?.length ?? 0) > 0 ||
      (product.product_modifiers?.length ?? 0) > 0
    if (hasOptions) {
      setOptionProduct(product)
    } else {
      addItem(product)
    }
  }

  function openCheckout() {
    if (items.length === 0) return
    setCheckoutError('')
    setCheckoutOpen(true)
  }

  async function handlePlaceOrder({ paymentMethod, amountTendered, paymentReference }) {
    if (submittingRef.current) return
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
        if (/unavailable|not found/i.test(message)) {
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

  const cartElement = (
    <CartPanel
      items={items}
      orderType={orderType}
      onOrderTypeChange={setOrderType}
      notes={notes}
      onNotesChange={setNotes}
      itemCount={itemCount}
      total={total}
      onSetQuantity={setQuantity}
      onRemoveItem={removeItem}
      onClear={clearCart}
      onCheckout={openCheckout}
      onCloseMobile={mobileCartOpen ? () => setMobileCartOpen(false) : undefined}
    />
  )

  return (
    <div className="relative flex h-full min-h-0 flex-col md:flex-row">
      <section className="min-h-0 flex-1 overflow-hidden">
        <MenuGrid
          products={products}
          loading={loading}
          error={error}
          reload={reload}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          productQuantities={productQuantities}
          onSelectProduct={handleSelectProduct}
        />
      </section>

      <div className="hidden min-h-0 w-[360px] shrink-0 border-l border-stone-200 lg:w-[400px] md:flex md:flex-col">
        {cartElement}
      </div>

      {/* Mobile sticky bottom order bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm md:hidden">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="flex min-h-12 w-full items-center justify-between rounded-xl bg-amber-500 px-4 py-3 font-bold text-stone-900 active:bg-amber-600"
        >
          <span>
            View Order · {itemCount} {itemCount === 1 ? 'item' : 'items'} ({ORDER_TYPE_LABEL[orderType]})
          </span>
          <span className="text-lg">{peso(total)}</span>
        </button>
      </div>

      {/* Mobile full-height cart drawer */}
      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-40 flex flex-col bg-white md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Current order"
        >
          {cartElement}
        </div>
      )}

      {optionProduct && (
        <ItemOptionsModal
          product={optionProduct}
          onAdd={addItem}
          onClose={() => setOptionProduct(null)}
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
