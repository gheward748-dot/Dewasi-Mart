import React, { useMemo, useState } from 'react';
import { CATEGORIES } from '../data/demoData';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';

export default function CatalogPage() {
  const {
    products,
    loading,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
  } = useStore();

  const [sortBy, setSortBy] = useState('featured');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
      const queryMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return catMatch && queryMatch;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (sortBy === 'featured') {
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return list;
  }, [products, selectedCategory, searchQuery, sortBy]);

  return (
    <section className="section">
      <div className="container">
        <div className="section-header" style={{ marginBottom: '16px' }}>
          <div>
            <h1 className="section-title">
              {selectedCategory === 'All' ? 'All Store Products' : selectedCategory}
            </h1>
            <p className="section-sub">
              {searchQuery
                ? `Showing results for "${searchQuery}"`
                : 'Browse verified hardware, paints, plumbing, tanks & essentials'}
            </p>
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
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="All">All Categories ({products.length})</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {(selectedCategory !== 'All' || searchQuery) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSelectedCategory('All');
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
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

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
              Try clearing your search term or switching to All Categories.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
            >
              Show All Products
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}