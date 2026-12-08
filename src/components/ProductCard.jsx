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
    <article className="product-card">
      <div className="product-thumb" onClick={openDetail}>
        {product.badge && <span className="product-badge-top">{product.badge}</span>}
        {discountPct > 0 && <span className="product-discount-tag">{discountPct}% OFF</span>}
        <ProductArtwork product={product} size={118} />
      </div>

      <div className="product-body">
        <div className="product-meta">
          <span>{product.category}</span>
          <span>{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</span>
        </div>

        <h3 className="product-title" onClick={openDetail}>
          {product.name}
        </h3>

        <p className="product-unit">{product.unit}</p>

        <div className="product-price-row">
          <span className="price-current">{formatINR(product.price)}</span>
          {product.mrp > product.price && (
            <span className="price-mrp">{formatINR(product.mrp)}</span>
          )}
        </div>

        <div className="product-card-footer">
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