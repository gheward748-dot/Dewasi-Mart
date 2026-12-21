import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { groupCatalogProducts } from '../utils/productGroups';
import { CategoryIcon } from '../components/Icons';
import ProductCard from '../components/ProductCard';
import ProductOptionsModal from '../components/ProductOptionsModal';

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

  const [activeOptionsGroup, setActiveOptionsGroup] = useState(null);

  const inStockFirst = useMemo(
    () => [
      ...products.filter((p) => Number(p.stock) > 0 && p.featured),
      ...products.filter((p) => Number(p.stock) > 0 && !p.featured),
      ...products.filter((p) => Number(p.stock) <= 0),
    ],
    [products]
  );

  const paintsCategory =
    categoriesList.find(
      (c) => c.id === 'paints' || c.name.toLowerCase().includes('paint')
    ) || { name: 'Paints' };
  const paintSubCategories = subCategoriesList.filter(
    (s) => s.parentCategory === paintsCategory.name
  );

  const topPaintsGrouped = useMemo(
    () =>
      groupCatalogProducts(
        inStockFirst.filter((p) => p.category === paintsCategory.name)
      ).slice(0, 8),
    [inStockFirst, paintsCategory.name]
  );

  const otherProductsGrouped = useMemo(
    () =>
      groupCatalogProducts(
        inStockFirst.filter((p) => p.category !== paintsCategory.name)
      ).slice(0, 8),
    [inStockFirst, paintsCategory.name]
  );

  return (
    <>
      {/* Clean Compact Hero Banner */}
      <section style={{ padding: '14px 0 8px' }}>
        <div className="container">
          <div className="home-hero-banner">
            <div>
              <span
                style={{
                  display: 'inline-block',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#dcfce7',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  marginBottom: '8px',
                }}
              >
                Jojawar, Pali &amp; Surrounding Villages
              </span>
              <h1 style={{ color: '#ffffff', fontSize: 'clamp(1.3rem, 2.8vw, 2.1rem)', lineHeight: 1.2 }}>
                Paints, Plumbing, Hardware &amp; Building Supplies
              </h1>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: '#ffffff', color: '#14532d', padding: '9px 15px' }}
                onClick={() =>
                  navigate('catalog', { category: paintsCategory.name, subCategory: 'All' })
                }
              >
                Shop {paintsCategory.name}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.3)',
                  padding: '9px 15px',
                }}
                onClick={() => navigate('catalog', { category: 'All', subCategory: 'All' })}
              >
                View All Products
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Shop by Category — Responsive 3-Col Mobile / Auto Desktop Grid */}
      <section style={{ padding: '18px 0 10px' }} id="categories-section">
        <div className="container">
          <div className="section-header" style={{ marginBottom: '14px' }}>
            <h2 className="section-title" style={{ fontSize: '1.25rem' }}>Shop by Category</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('catalog', { category: 'All', subCategory: 'All' })}
            >
              All Products
            </button>
          </div>

          <div className="home-cat-grid">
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
                    gap: '6px',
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
                      padding: customImg ? '8px' : '14px',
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
                      <div style={{ color: '#15803d', transform: 'scale(1.35)' }}>
                        <CategoryIcon category={cat.name} size={26} />
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#1f2937', lineHeight: 1.25 }}>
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
        <section style={{ padding: '14px 0 18px' }}>
          <div className="container">
            <div className="section-header" style={{ marginBottom: '14px' }}>
              <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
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

            <div className="home-cat-grid">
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
                      gap: '6px',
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
                        padding: customSubImg ? '8px' : '14px',
                      }}
                    >
                      {customSubImg ? (
                        <img
                          src={customSubImg}
                          alt={sub.label || sub.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <div style={{ color: '#15803d', transform: 'scale(1.25)' }}>
                          <CategoryIcon category="Paints" size={24} />
                        </div>
                      )}
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#1f2937', lineHeight: 1.25 }}>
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
      <section className="section section-muted" style={{ padding: '24px 0' }}>
        <div className="container">
          <div className="section-header" style={{ marginBottom: '14px' }}>
            <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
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
              {topPaintsGrouped.map((grp) => (
                <ProductCard
                  key={grp.groupKey}
                  group={grp}
                  onOpenOptions={setActiveOptionsGroup}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* More Supplies Right on the Homepage */}
      {otherProductsGrouped.length > 0 && (
        <section className="section" style={{ padding: '24px 0' }}>
          <div className="container">
            <div className="section-header" style={{ marginBottom: '14px' }}>
              <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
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
              {otherProductsGrouped.map((grp) => (
                <ProductCard
                  key={grp.groupKey}
                  group={grp}
                  onOpenOptions={setActiveOptionsGroup}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {activeOptionsGroup && (
        <ProductOptionsModal
          group={activeOptionsGroup}
          onClose={() => setActiveOptionsGroup(null)}
        />
      )}
    </>
  );
}
