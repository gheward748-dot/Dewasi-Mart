import React from 'react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/Icons';
import ProductCard from '../components/ProductCard';

export default function HomePage() {
  const {
    products,
    categoriesList,
    subCategoriesList,
    storefrontMedia,
    loading,
    error,
    loadInitialData,
    navigate,
  } = useStore();

  const inStockFirst = [
    ...products.filter((p) => p.stock > 0 && p.featured),
    ...products.filter((p) => p.stock > 0 && !p.featured),
    ...products.filter((p) => p.stock <= 0),
  ];

  const paintsCategory =
    categoriesList.find(
      (c) => c.id === 'paints' || c.name.toLowerCase().includes('paint')
    ) || { name: 'Paints' };
  const paintSubCategories = subCategoriesList.filter(
    (s) => s.parentCategory === paintsCategory.name
  );

  const topPaints = inStockFirst
    .filter((p) => p.category === paintsCategory.name)
    .slice(0, 8);
  const paintIds = new Set(topPaints.map((p) => p.id));
  const otherProducts = inStockFirst.filter((p) => !paintIds.has(p.id)).slice(0, 8);

  return (
    <>
      {/* Clean Compact Hero Banner */}
      <section style={{ padding: '18px 0 10px' }}>
        <div className="container">
          <div
            style={{
              background: 'linear-gradient(120deg, #134e2e 0%, #15803d 65%, #166534 100%)',
              color: '#ffffff',
              borderRadius: '16px',
              padding: '26px 28px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}
          >
            <div>
              <span
                style={{
                  display: 'inline-block',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#dcfce7',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  marginBottom: '10px',
                }}
              >
                Jojawar, Pali &amp; Surrounding Villages
              </span>
              <h1 style={{ color: '#ffffff', fontSize: 'clamp(1.45rem, 2.8vw, 2.1rem)', lineHeight: 1.18 }}>
                Paints, Plumbing, Hardware &amp; Building Supplies
              </h1>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                style={{ background: '#ffffff', color: '#14532d' }}
                onClick={() =>
                  navigate('catalog', { category: paintsCategory.name, subCategory: 'All' })
                }
              >
                Shop {paintsCategory.name}
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.3)',
                }}
                onClick={() => navigate('catalog', { category: 'All', subCategory: 'All' })}
              >
                View All Products
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Shop by Category — HomeRun Visual Tile Grid */}
      <section style={{ padding: '24px 0 12px' }} id="categories-section">
        <div className="container">
          <div className="section-header" style={{ marginBottom: '16px' }}>
            <h2 className="section-title" style={{ fontSize: '1.3rem' }}>Shop by Category</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('catalog', { category: 'All', subCategory: 'All' })}
            >
              All Products
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
              gap: '14px',
            }}
          >
            {categoriesList.map((cat) => {
              const customImg = cat.imageUrl || storefrontMedia?.categories?.[cat.name];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigate('catalog', { category: cat.name, subCategory: 'All' })}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      aspectRatio: '1 / 1',
                      borderRadius: '14px',
                      background: '#f4f7f5',
                      border: '1px solid #e2e8e4',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                      padding: customImg ? '8px' : '16px',
                      transition: 'border-color 0.15s ease, transform 0.15s ease',
                    }}
                  >
                    {customImg ? (
                      <img
                        src={customImg}
                        alt={cat.name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <div style={{ color: '#15803d', transform: 'scale(1.5)' }}>
                        <CategoryIcon category={cat.name} size={28} />
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#1f2937' }}>
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Paints Sub-Categories Strip */}
      {paintSubCategories.length > 0 && (
        <section style={{ padding: '18px 0 18px' }}>
          <div className="container">
            <div className="section-header" style={{ marginBottom: '14px' }}>
              <h2 className="section-title" style={{ fontSize: '1.3rem' }}>
                Explore {paintsCategory.name}
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  navigate('catalog', { category: paintsCategory.name, subCategory: 'All' })
                }
              >
                All {paintsCategory.name}
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                gap: '14px',
              }}
            >
              {paintSubCategories.map((sub) => {
                const customSubImg = sub.imageUrl || storefrontMedia?.subCategories?.[sub.name];
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      navigate('catalog', {
                        category: paintsCategory.name,
                        subCategory: sub.name,
                      })
                    }
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '1 / 1',
                        borderRadius: '14px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8e4',
                        display: 'grid',
                        placeItems: 'center',
                        overflow: 'hidden',
                        padding: customSubImg ? '8px' : '16px',
                      }}
                    >
                      {customSubImg ? (
                        <img
                          src={customSubImg}
                          alt={sub.label || sub.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <div style={{ color: '#15803d', transform: 'scale(1.35)' }}>
                          <CategoryIcon category="Paints" size={26} />
                        </div>
                      )}
                    </div>
                    <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#1f2937' }}>
                      {sub.label || sub.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {error && (
        <section className="container" style={{ marginBottom: '20px' }}>
          <div
            className="alert alert-error"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}
          >
            <span>{error}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadInitialData}>
              Retry
            </button>
          </div>
        </section>
      )}

      {/* Top Paints Right on the Homepage */}
      <section className="section section-muted" style={{ padding: '28px 0' }}>
        <div className="container">
          <div className="section-header" style={{ marginBottom: '16px' }}>
            <h2 className="section-title" style={{ fontSize: '1.35rem' }}>
              Paints, Emulsions &amp; Waterproofing
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                navigate('catalog', { category: paintsCategory.name, subCategory: 'All' })
              }
            >
              See All {paintsCategory.name}
            </button>
          </div>

          {loading ? (
            <div className="skeleton-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton-card" />
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {topPaints.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* More Supplies Right on the Homepage */}
      {otherProducts.length > 0 && (
        <section className="section" style={{ padding: '28px 0' }}>
          <div className="container">
            <div className="section-header" style={{ marginBottom: '16px' }}>
              <h2 className="section-title" style={{ fontSize: '1.35rem' }}>
                Plumbing, Hardware &amp; More Supplies
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('catalog', { category: 'All', subCategory: 'All' })}
              >
                View All
              </button>
            </div>

            <div className="product-grid">
              {otherProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
