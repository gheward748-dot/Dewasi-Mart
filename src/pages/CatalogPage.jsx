import React, { useMemo, useState } from 'react';
import {
  CATEGORIES,
  inferPaintSubCategory,
  PAINT_SUBCATEGORIES,
} from '../data/demoData';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/Icons';
import ProductCard from '../components/ProductCard';

export default function CatalogPage() {
  const {
    products,
    storefrontMedia,
    loading,
    selectedCategory,
    setSelectedCategory,
    selectedSubCategory,
    setSelectedSubCategory,
    searchQuery,
    setSearchQuery,
  } = useStore();

  const [sortBy, setSortBy] = useState('featured');

  const isPaintsView = selectedCategory === 'Paints';

  const paintSubCounts = useMemo(() => {
    const map = {};
    PAINT_SUBCATEGORIES.forEach((s) => {
      map[s.name] = 0;
    });
    products.forEach((p) => {
      if (p.category === 'Paints') {
        const sub = inferPaintSubCategory(p);
        map[sub] = (map[sub] || 0) + 1;
      }
    });
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
      const subMatch =
        !isPaintsView ||
        selectedSubCategory === 'All' ||
        inferPaintSubCategory(p) === selectedSubCategory;
      const queryMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q);
      return catMatch && subMatch && queryMatch;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (sortBy === 'featured') {
      list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return list;
  }, [products, selectedCategory, selectedSubCategory, isPaintsView, searchQuery, sortBy]);

  const headingTitle = isPaintsView
    ? selectedSubCategory === 'All'
      ? 'All Paints & Coatings'
      : PAINT_SUBCATEGORIES.find((s) => s.name === selectedSubCategory)?.label || selectedSubCategory
    : selectedCategory === 'All'
    ? 'All Store Products'
    : selectedCategory;

  return (
    <section className="section" style={{ paddingTop: '24px' }}>
      <style>{`
        .catalog-split {
          display: grid;
          grid-template-columns: 235px 1fr;
          gap: 20px;
          align-items: start;
        }
        .subcat-sidebar {
          background: #ffffff;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
          position: sticky;
          top: 112px;
        }
        .subcat-btn {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          border: none;
          border-bottom: 1px solid #f1f5f2;
          background: #ffffff;
          text-align: left;
          font-size: 0.86rem;
          font-weight: 500;
          color: var(--text);
          transition: background 0.14s ease;
        }
        .subcat-btn:hover {
          background: var(--surface);
        }
        .subcat-btn.active {
          background: var(--green-soft);
          color: var(--green-dark);
          font-weight: 700;
          border-left: 3px solid var(--green);
        }
        .subcat-thumb {
          width: 38px;
          height: 38px;
          border-radius: 8px;
          background: #f4f7f5;
          border: 1px solid var(--border);
          display: grid;
          place-items: center;
          flex-shrink: 0;
          overflow: hidden;
        }
        @media (max-width: 820px) {
          .catalog-split {
            grid-template-columns: 1fr;
          }
          .subcat-sidebar {
            position: static;
            display: flex;
            overflow-x: auto;
            border-radius: 10px;
          }
          .subcat-btn {
            width: auto;
            white-space: nowrap;
            border-bottom: none;
            border-right: 1px solid #f1f5f2;
            padding: 8px 12px;
          }
          .subcat-btn.active {
            border-left: none;
            border-bottom: 3px solid var(--green);
          }
        }
      `}</style>

      <div className="container">
        <div className="section-header" style={{ marginBottom: '14px' }}>
          <div>
            <h1 className="section-title">{headingTitle}</h1>
            {searchQuery && (
              <p className="section-sub">Showing results for &ldquo;{searchQuery}&rdquo;</p>
            )}
          </div>
        </div>

        <div className="catalog-toolbar">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            <label htmlFor="cat-select" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Category:
            </label>
            <select
              id="cat-select"
              className="select-control"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setSelectedSubCategory('All');
              }}
            >
              <option value="All">All Categories ({products.length})</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {(selectedCategory !== 'All' || selectedSubCategory !== 'All' || searchQuery) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedSubCategory('All');
                  setSearchQuery('');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {filteredProducts.length} product(s)
            </span>
            <select
              className="select-control"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort products"
            >
              <option value="featured">Sort: Relevance</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className={isPaintsView ? 'catalog-split' : undefined}>
          {/* Left Sub-Category Sidebar (Just Like HomeRun!) */}
          {isPaintsView && (
            <aside className="subcat-sidebar" aria-label="Paint sub-categories">
              <button
                type="button"
                className={`subcat-btn ${selectedSubCategory === 'All' ? 'active' : ''}`}
                onClick={() => setSelectedSubCategory('All')}
              >
                <div className="subcat-thumb">
                  {storefrontMedia?.categories?.Paints ? (
                    <img
                      src={storefrontMedia.categories.Paints}
                      alt="All Paints"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <CategoryIcon category="Paints" size={18} />
                  )}
                </div>
                <div>
                  <div>All Paints</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                    {products.filter((p) => p.category === 'Paints').length} items
                  </div>
                </div>
              </button>

              {PAINT_SUBCATEGORIES.map((sub) => {
                const subImg = storefrontMedia?.subCategories?.[sub.name];
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`subcat-btn ${selectedSubCategory === sub.name ? 'active' : ''}`}
                    onClick={() => setSelectedSubCategory(sub.name)}
                  >
                    <div className="subcat-thumb">
                      {subImg ? (
                        <img
                          src={subImg}
                          alt={sub.label}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <CategoryIcon category="Paints" size={18} />
                      )}
                    </div>
                    <div>
                      <div>{sub.label}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                        {paintSubCounts[sub.name] || 0} items
                      </div>
                    </div>
                  </button>
                );
              })}
            </aside>
          )}

          {/* Main Product Grid */}
          <div>
            {loading ? (
              <div className="skeleton-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div key={n} className="skeleton-card" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="card-box" style={{ textAlign: 'center', padding: '48px 20px' }}>
                <h3 style={{ marginBottom: '8px' }}>No matching products found</h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '18px' }}>
                  Try selecting another sub-category or clearing your search filter.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedSubCategory('All');
                    setSearchQuery('');
                  }}
                >
                  Show All Products
                </button>
              </div>
            ) : (
              <div
                className="product-grid"
                style={
                  isPaintsView
                    ? { gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }
                    : undefined
                }
              >
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
