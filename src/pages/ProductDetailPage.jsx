import React, { useEffect, useMemo, useState } from 'react';
import { formatINR, useStore } from '../context/StoreContext';
import { groupCatalogProducts } from '../utils/productGroups';
import ProductArtwork from '../components/ProductArtwork';
import ProductCard from '../components/ProductCard';
import ProductOptionsModal from '../components/ProductOptionsModal';

export default function ProductDetailPage() {
  const { products, selectedProductId, addToCart, navigate } = useStore();
  const [qty, setQty] = useState(1);
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedOptionKey, setSelectedOptionKey] = useState('');
  const [activeOptionsGroup, setActiveOptionsGroup] = useState(null);

  const allGroups = useMemo(() => groupCatalogProducts(products), [products]);

  const currentGroup = useMemo(() => {
    const byGroup = allGroups.find((g) =>
      g.options.some((o) => o.productId === selectedProductId)
    );
    if (byGroup) return byGroup;
    const raw = products.find((p) => p.id === selectedProductId);
    if (!raw) return null;
    return {
      groupKey: raw.id,
      baseName: raw.name,
      brands: raw.brand ? [raw.brand] : [],
      sizes: [raw.unit],
      primaryProduct: raw,
      options: [
        {
          optionKey: raw.id,
          productId: raw.id,
          variantId: null,
          brand: raw.brand || '',
          label: raw.unit,
          displayLabel: raw.brand ? `${raw.brand} • ${raw.unit}` : raw.unit,
          price: Number(raw.price),
          mrp: Number(raw.mrp) || Number(raw.price),
          product: raw,
        },
      ],
    };
  }, [allGroups, products, selectedProductId]);

  const brands = useMemo(() => {
    if (!currentGroup) return [];
    return Array.from(
      new Set((currentGroup.options || []).map((o) => o.brand || '').filter(Boolean))
    );
  }, [currentGroup]);

  useEffect(() => {
    setQty(1);
    if (!currentGroup) {
      setSelectedBrand('');
      setSelectedOptionKey('');
      return;
    }
    const matchingOpt =
      currentGroup.options.find((o) => o.productId === selectedProductId) ||
      currentGroup.options[0];
    setSelectedBrand(matchingOpt?.brand || brands[0] || '');
    setSelectedOptionKey(matchingOpt?.optionKey || '');
  }, [selectedProductId, currentGroup, brands]);

  const visibleOptions = useMemo(() => {
    if (!currentGroup) return [];
    if (brands.length <= 1 || !selectedBrand) return currentGroup.options;
    const filtered = currentGroup.options.filter(
      (o) => (o.brand || 'Standard') === selectedBrand
    );
    return filtered.length > 0 ? filtered : currentGroup.options;
  }, [currentGroup, brands.length, selectedBrand]);

  const activeOption = useMemo(() => {
    if (!currentGroup) return null;
    return (
      visibleOptions.find((o) => o.optionKey === selectedOptionKey) ||
      visibleOptions[0] ||
      currentGroup.options[0]
    );
  }, [currentGroup, visibleOptions, selectedOptionKey]);

  const relatedGroups = useMemo(() => {
    if (!currentGroup || !activeOption) return [];
    const prod = activeOption.product;
    const sameCategory = products.filter(
      (p) => p.category === prod.category && p.id !== prod.id
    );
    return groupCatalogProducts(sameCategory)
      .filter((g) => g.groupKey !== currentGroup.groupKey)
      .slice(0, 4);
  }, [products, currentGroup, activeOption]);

  if (!currentGroup || !activeOption) {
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

  const product = activeOption.product;

  const handleSelectBrand = (nextBrand) => {
    setSelectedBrand(nextBrand);
    const brandOpts = currentGroup.options.filter(
      (o) => (o.brand || 'Standard') === nextBrand
    );
    // Keep same size if available in the newly clicked brand
    const sameSize = brandOpts.find((o) => o.label === activeOption.label);
    const nextOpt = sameSize || brandOpts[0];
    if (nextOpt) setSelectedOptionKey(nextOpt.optionKey);
  };

  const discountPct =
    activeOption.mrp > activeOption.price
      ? Math.round(((activeOption.mrp - activeOption.price) / activeOption.mrp) * 100)
      : 0;

  const handleBuyNow = () => {
    addToCart(activeOption.productId, qty, activeOption.variantId);
    navigate('checkout');
  };

  const handleShareWhatsApp = () => {
    const shareUrl = window.location.href;
    const msg = [
      `*${currentGroup.baseName}* (${activeOption.displayLabel || activeOption.label})`,
      `Price at DEWASI MART (Jojawar): *${formatINR(activeOption.price)}*${
        activeOption.mrp > activeOption.price ? ` (MRP ${formatINR(activeOption.mrp)})` : ''
      }`,
      shareUrl,
    ].join('\n');
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const hasStockCap = Number(product.stock) > 0;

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
          <span style={{ color: 'var(--text)', fontWeight: 600 }}>{currentGroup.baseName}</span>
        </nav>

        <div className="detail-grid">
          <div className="detail-visual">
            <ProductArtwork product={product} size={220} />
          </div>

          <div className="detail-info">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="hero-tile-badge">{product.category}</span>
              {activeOption.brand && (
                <span className="status-pill status-ok">{activeOption.brand}</span>
              )}
              <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                SKU: {product.sku}
              </span>
            </div>

            <h1>{currentGroup.baseName}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
              Selected: <strong>{activeOption.displayLabel || activeOption.label}</strong>
            </p>

            {/* Brand Selector */}
            {brands.length > 1 && (
              <div style={{ marginTop: '14px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '8px' }}>
                  Select Brand ({brands.length} Brands Available):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {brands.map((b) => {
                    const isSelected = b === selectedBrand;
                    return (
                      <button
                        key={b}
                        type="button"
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => handleSelectBrand(b)}
                      >
                        {b}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pack / Size Selector Pills */}
            {visibleOptions.length > 1 && (
              <div style={{ marginTop: '14px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '8px' }}>
                  Choose Pack / Size ({visibleOptions.length} Options):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {visibleOptions.map((opt) => {
                    const isSelected = opt.optionKey === activeOption.optionKey;
                    return (
                      <button
                        key={opt.optionKey}
                        type="button"
                        onClick={() => setSelectedOptionKey(opt.optionKey)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '10px',
                          border: isSelected
                            ? '2px solid var(--green)'
                            : '1px solid var(--border-strong)',
                          background: isSelected ? 'var(--green-soft)' : '#ffffff',
                          color: isSelected ? 'var(--green-dark)' : 'var(--text)',
                          textAlign: 'left',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                          minWidth: '82px',
                        }}
                      >
                        <strong style={{ fontSize: '0.86rem' }}>{opt.label}</strong>
                        <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                          {formatINR(opt.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="detail-price-box">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                  {formatINR(activeOption.price)}
                </span>
                {activeOption.mrp > activeOption.price && (
                  <span style={{ textDecoration: 'line-through', color: 'var(--text-light)' }}>
                    MRP {formatINR(activeOption.mrp)}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="status-pill status-ok">Save {discountPct}%</span>
                )}
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                {hasStockCap
                  ? `In Stock (${product.stock} available for dispatch)`
                  : 'Available for COD & WhatsApp Order'}
              </p>
            </div>

            <p style={{ color: 'var(--text)', marginBottom: '20px', lineHeight: 1.65 }}>
              {product.description}
            </p>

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
                  onClick={() =>
                    setQty((q) => (hasStockCap ? Math.min(Number(product.stock), q + 1) : q + 1))
                  }
                >
                  +
                </button>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => addToCart(activeOption.productId, qty, activeOption.variantId)}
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

              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleShareWhatsApp}
              >
                Share on WhatsApp
              </button>
            </div>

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

        {relatedGroups.length > 0 && (
          <div style={{ marginTop: '52px' }}>
            <h2 className="section-title" style={{ marginBottom: '18px' }}>
              More in {product.category}
            </h2>
            <div className="product-grid">
              {relatedGroups.map((grp) => (
                <ProductCard
                  key={grp.groupKey}
                  group={grp}
                  onOpenOptions={setActiveOptionsGroup}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {activeOptionsGroup && (
        <ProductOptionsModal
          group={activeOptionsGroup}
          onClose={() => setActiveOptionsGroup(null)}
        />
      )}
    </section>
  );
}