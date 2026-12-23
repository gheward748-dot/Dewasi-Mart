import React from 'react';
import { formatINR, useStore } from '../context/StoreContext';
import { CloseIcon } from './Icons';
import ProductArtwork from './ProductArtwork';

export default function ProductOptionsModal({ group, onClose }) {
  const { cart, addToCart, updateCartQty, navigate } = useStore();

  if (!group) return null;

  const { baseName, primaryProduct, options } = group;

  const getCartQty = (opt) => {
    const entry = cart.find(
      (i) =>
        i.productId === opt.productId &&
        (i.variantId || null) === (opt.variantId || null)
    );
    return entry ? entry.quantity : 0;
  };

  return (
    <div
      className="options-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Select pack size for ${baseName}`}
      onClick={onClose}
    >
      <div className="options-sheet" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '10px',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                padding: '4px',
              }}
            >
              <ProductArtwork product={primaryProduct} size={44} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: '1rem', lineHeight: 1.25 }}>{baseName}</h3>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Select pack size ({options.length} options)
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close pack options"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '55vh', overflowY: 'auto' }}>
          {options.map((opt) => {
            const qty = getCartQty(opt);
            const savePct =
              opt.mrp > opt.price
                ? Math.round(((opt.mrp - opt.price) / opt.mrp) * 100)
                : 0;

            return (
              <div
                key={opt.optionKey}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '11px 12px',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  background: qty > 0 ? 'var(--green-soft)' : '#ffffff',
                  borderColor: qty > 0 ? 'var(--green-border)' : 'var(--border)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.96rem', color: 'var(--text)' }}>
                      {opt.label}
                    </strong>
                    {savePct > 0 && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: '#1d4ed8',
                          color: '#ffffff',
                          padding: '2px 6px',
                          borderRadius: '4px',
                        }}
                      >
                        Save {savePct}%
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '3px' }}>
                    <strong style={{ fontSize: '1rem', color: 'var(--green-dark)' }}>
                      {formatINR(opt.price)}
                    </strong>
                    {opt.mrp > opt.price && (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-light)', textDecoration: 'line-through' }}>
                        {formatINR(opt.mrp)}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ flexShrink: 0, width: '112px' }}>
                  {qty > 0 ? (
                    <div className="qty-stepper">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => updateCartQty(opt.productId, qty - 1, opt.variantId)}
                        style={{ padding: '6px 10px' }}
                      >
                        -
                      </button>
                      <span>{qty}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => updateCartQty(opt.productId, qty + 1, opt.variantId)}
                        style={{ padding: '6px 10px' }}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm btn-full"
                      onClick={() => addToCart(opt.productId, 1, opt.variantId)}
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm btn-full"
          style={{ marginTop: '14px' }}
          onClick={() => {
            onClose();
            navigate('product', { productId: primaryProduct.id });
          }}
        >
          View Full Product Details &rarr;
        </button>
      </div>
    </div>
  );
}