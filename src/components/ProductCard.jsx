import React from 'react';
import { formatINR, useStore } from '../context/StoreContext';
import ProductArtwork from './ProductArtwork';

export default function ProductCard({ product }) {
  const { cart, addToCart, updateCartQty, navigate } = useStore();
  const cartEntry = cart.find((i) => i.productId === product.id);

  const discountPct =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;

  const openDetail = () => navigate('product', { productId: product.id });

  return (
    <article
      className="product-card"
      style={{
        borderRadius: '14px',
        border: '1px solid #e5eae7',
        background: '#ffffff',
      }}
    >
      <div
        className="product-thumb"
        onClick={openDetail}
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #f1f5f2',
          height: '190px',
          padding: '16px',
        }}
      >
        {discountPct > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '10px',
              left: '10px',
              background: '#1d4ed8',
              color: '#ffffff',
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '4px 8px',
              borderRadius: '6px',
              lineHeight: 1.15,
            }}
          >
            Save {discountPct}%
          </span>
        )}
        <ProductArtwork product={product} size={126} />
      </div>

      <div className="product-body" style={{ padding: '12px 14px 14px', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              fontSize: '1.15rem',
              fontWeight: 800,
              color: '#111827',
            }}
          >
            {formatINR(product.price)}
          </span>
          {product.mrp > product.price && (
            <span style={{ fontSize: '0.8rem', color: '#9ca3af', textDecoration: 'line-through' }}>
              {formatINR(product.mrp)}
            </span>
          )}
        </div>

        <h3
          className="product-title"
          onClick={openDetail}
          style={{
            fontSize: '0.92rem',
            fontWeight: 600,
            lineHeight: 1.35,
            color: '#1f2937',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            minHeight: '2.5em',
          }}
        >
          {product.name}
        </h3>

        <p className="product-unit" style={{ fontSize: '0.78rem', color: '#6b7280' }}>
          {product.unit}
        </p>

        <div className="product-card-footer" style={{ paddingTop: '6px' }}>
          {product.stock <= 0 ? (
            <button type="button" className="btn btn-secondary btn-sm btn-full" disabled>
              Out of Stock
            </button>
          ) : cartEntry ? (
            <div className="qty-stepper">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => updateCartQty(product.id, cartEntry.quantity - 1)}
              >
                -
              </button>
              <span>{cartEntry.quantity} in cart</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => updateCartQty(product.id, cartEntry.quantity + 1)}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm btn-full"
              onClick={() => addToCart(product.id, 1)}
            >
              Add to Cart
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
