import React, { useState } from 'react';
import { formatINR, useStore } from '../context/StoreContext';
import ProductArtwork from '../components/ProductArtwork';
import ProductCard from '../components/ProductCard';

export default function ProductDetailPage() {
  const { products, selectedProductId, addToCart, navigate } = useStore();
  const [qty, setQty] = useState(1);

  const product = products.find((p) => p.id === selectedProductId);

  if (!product) {
    return (
      <section className="section">
        <div className="container">
          <div className="card-box" style={{ textAlign: 'center', padding: '44px 20px' }}>
            <h2 style={{ marginBottom: '8px' }}>Product not found</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
              This item may have been removed or is unavailable.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('catalog', { category: 'All' })}
            >
              Return to Catalog
            </button>
          </div>
        </div>
      </section>
    );
  }

  const discountPct =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;

  const related = products
    .filter((p) => p.category === product.category && p.id !== product.id)
    .slice(0, 4);

  const handleBuyNow = () => {
    addToCart(product.id, qty);
    navigate('checkout');
  };

  return (
    <section className="section">
      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <button type="button" onClick={() => navigate('home')}>
            Home
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={() => navigate('catalog', { category: product.category })}
          >
            {product.category}
          </button>
          <span>/</span>
          <span style={{ color: 'var(--text)', fontWeight: 600 }}>{product.name}</span>
        </nav>

        <div className="detail-grid">
          <div className="detail-visual">
            <ProductArtwork product={product} size={220} />
          </div>

          <div className="detail-info">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="hero-tile-badge">{product.category}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                SKU: {product.sku}
              </span>
            </div>

            <h1>{product.name}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
              Pack / Unit: <strong>{product.unit}</strong>
            </p>

            <div className="detail-price-box">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                  {formatINR(product.price)}
                </span>
                {product.mrp > product.price && (
                  <span style={{ textDecoration: 'line-through', color: 'var(--text-light)' }}>
                    MRP {formatINR(product.mrp)}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="status-pill status-ok">Save {discountPct}%</span>
                )}
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                {product.stock > 0
                  ? `In Stock (${product.stock} available for dispatch)`
                  : 'Currently Out of Stock'}
              </p>
            </div>

            <p style={{ color: 'var(--text)', marginBottom: '20px', lineHeight: 1.65 }}>
              {product.description}
            </p>

            {product.stock > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <div className="qty-stepper" style={{ width: '132px' }}>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                  >
                    -
                  </button>
                  <span>{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => addToCart(product.id, qty)}
                >
                  Add to Cart
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleBuyNow}
                >
                  Buy Now (COD / WhatsApp)
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-secondary" disabled>
                Currently Out of Stock
              </button>
            )}

            {product.specs && Object.keys(product.specs).length > 0 && (
              <table className="specs-table">
                <tbody>
                  {Object.entries(product.specs).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>
                        <strong>{v}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {related.length > 0 && (
          <div style={{ marginTop: '52px' }}>
            <h2 className="section-title" style={{ marginBottom: '18px' }}>
              More in {product.category}
            </h2>
            <div className="product-grid">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}