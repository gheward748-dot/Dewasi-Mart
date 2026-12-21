import React from 'react';
import {
  FREE_DELIVERY_THRESHOLD,
  formatINR,
  useStore,
} from '../context/StoreContext';
import { CloseIcon } from './Icons';
import ProductArtwork from './ProductArtwork';

export default function CartDrawer() {
  const {
    cartOpen,
    setCartOpen,
    cartItemsDetailed,
    cartCount,
    cartSubtotal,
    deliveryFee,
    cartTotal,
    updateCartQty,
    removeFromCart,
    navigate,
  } = useStore();

  if (!cartOpen) return null;

  const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - cartSubtotal);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart"
      onClick={() => setCartOpen(false)}
    >
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h3>Your Cart ({cartCount})</h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Saved automatically in this browser
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {cartItemsDetailed.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 16px' }}>
              <h4 style={{ marginBottom: '8px' }}>Your cart is empty</h4>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '18px' }}>
                Add paints, pipes, hardware, or daily essentials to start your order.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCartOpen(false);
                  navigate('catalog', { category: 'All' });
                }}
              >
                Browse Products
              </button>
            </div>
          ) : (
            <>
              <div className={`alert ${remainingForFreeDelivery === 0 ? 'alert-success' : 'alert-info'}`}>
                {remainingForFreeDelivery === 0
                  ? 'Free local delivery unlocked on this order!'
                  : `Add ${formatINR(remainingForFreeDelivery)} more for free local delivery.`}
              </div>

              {cartItemsDetailed.map(({ cartKey, variantId, product, quantity, lineTotal }) => (
                <div className="cart-item" key={cartKey}>
                  <div className="cart-item-img">
                    <ProductArtwork product={product} size={50} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <strong style={{ fontSize: '0.88rem', lineHeight: 1.25 }}>
                        {product.name}
                      </strong>
                      <button
                        type="button"
                        onClick={() => removeFromCart(product.id, variantId)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--danger)',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          padding: 0,
                          flexShrink: 0,
                        }}
                      >
                        Remove
                      </button>
                    </div>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {product.unit} &bull; {formatINR(product.price)} each
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '4px',
                      }}
                    >
                      <div className="qty-stepper" style={{ width: '110px' }}>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, quantity - 1, variantId)}
                          style={{ padding: '4px 10px' }}
                        >
                          -
                        </button>
                        <span style={{ fontSize: '0.82rem' }}>{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, quantity + 1, variantId)}
                          style={{ padding: '4px 10px' }}
                        >
                          +
                        </button>
                      </div>
                      <strong style={{ fontSize: '0.94rem' }}>{formatINR(lineTotal)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {cartItemsDetailed.length > 0 && (
          <div className="drawer-footer">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px', fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Subtotal</span>
                <span>{formatINR(cartSubtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Delivery Charge</span>
                <span>{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 800,
                  fontSize: '1.05rem',
                  paddingTop: '8px',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <span>Total Payable</span>
                <span>{formatINR(cartTotal)}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => {
                setCartOpen(false);
                navigate('checkout');
              }}
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
