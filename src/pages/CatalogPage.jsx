import React, { useMemo, useState } from 'react';
import { inferPaintSubCategory } from '../data/demoData';
import { useStore } from '../context/StoreContext';
import { groupCatalogProducts } from '../utils/productGroups';
import { CategoryIcon } from '../components/Icons';
import ProductCard from '../components/ProductCard';
import ProductOptionsModal from '../components/ProductOptionsModal';

export default function CatalogPage() {
  const {
    products,
    categoriesList,
    subCategoriesList,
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
  const [activeOptionsGroup, setActiveOptionsGroup] = useState(null);

  const activeCategoryObj = useMemo(
    () => categoriesList.find((c) => c.name === selectedCategory) || null,
    [categoriesList, selectedCategory]
  );

  const activeSubs = useMemo(
    () => subCategoriesList.filter((s) => s.parentCategory === selectedCategory),
    [subCategoriesList, selectedCategory]
  );

  const hasSubSidebar = selectedCategory !== 'All' && activeSubs.length > 0;
  const isPaintsView = selectedCategory.toLowerCase().includes('paint');

  const subCounts = useMemo(() => {
    const map = {};
    activeSubs.forEach((s) => {
      map[s.name] = 0;
    });
    if (!hasSubSidebar) return map;
    products.forEach((p) => {
      if (p.category === selectedCategory) {
        const sub = p.subCategory || (isPaintsView ? inferPaintSubCategory(p) : '');
        if (sub) {
          map[sub] = (map[sub] || 0) + 1;
        }
      }
    });
    return map;
  }, [products, activeSubs, hasSubSidebar, selectedCategory, isPaintsView]);

  const groupedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((p) => {
      const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
      const productSub =
        p.subCategory || (isPaintsView ? inferPaintSubCategory(p) : '');
      const subMatch =
        !hasSubSidebar ||
        selectedSubCategory === 'All' ||
        productSub === selectedSubCategory;
      const queryMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q);
      return catMatch && subMatch && queryMatch;
    });

    const groups = groupCatalogProducts(filtered);

    if (sortBy === 'price-asc') {
      return [...groups].sort((a, b) => a.primaryProduct.price - b.primaryProduct.price);
    }
    if (sortBy === 'price-desc') {
      return [...groups].sort((a, b) => b.primaryProduct.price - a.primaryProduct.price);
    }
    return [...groups].sort(
      (a, b) =>
        Number(Boolean(b.primaryProduct.featured)) -
        Number(Boolean(a.primaryProduct.featured))
    );
  }, [
    products,
    selectedCategory,
    selectedSubCategory,
    hasSubSidebar,
    isPaintsView,
    searchQuery,
    sortBy,
  ]);

  const headingTitle = hasSubSidebar
    ? selectedSubCategory === 'All'
      ? `All ${selectedCategory}`
      : activeSubs.find((s) => s.name === selectedSubCategory)?.label || selectedSubCategory
    : selectedCategory === 'All'
    ? 'All Store Products'
    : selectedCategory;

  const activeCategoryImg =
    activeCategoryObj?.imageUrl || storefrontMedia?.categories?.[selectedCategory];

  return (
    <section className="catalog-page-section">
      <div className={hasSubSidebar ? 'catalog-container' : 'container'}>
        <div className={hasSubSidebar ? 'catalog-split' : undefined}>
          {hasSubSidebar && (
            <aside className="subcat-sidebar" aria-label="Sub-categories">
              <button
                type="button"
                className={`subcat-btn ${selectedSubCategory === 'All' ? 'active' : ''}`}
                onClick={() => setSelectedSubCategory('All')}
              >
                <div className="subcat-thumb">
                  {activeCategoryImg ? (
                    <img
                      src={activeCategoryImg}
                      alt={`All ${selectedCategory}`}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <CategoryIcon category={selectedCategory} size={18} />
                  )}
                </div>
                <div className="subcat-text">
                  <div className="subcat-label">All {selectedCategory}</div>
                  <div className="subcat-count">
                    {products.filter((p) => p.category === selectedCategory).length} items
                  </div>
                </div>
              </button>

              {activeSubs.map((sub) => {
                const subImg = sub.imageUrl || storefrontMedia?.subCategories?.[sub.name];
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
                          alt={sub.label || sub.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <CategoryIcon category={selectedCategory} size={18} />
                      )}
                    </div>
                    <div className="subcat-text">
                      <div className="subcat-label">{sub.label || sub.name}</div>
                      <div className="subcat-count">{subCounts[sub.name] || 0} items</div>
                    </div>
                  </button>
                );
              })}
            </aside>
          )}

          <div className={hasSubSidebar ? 'catalog-main-pane' : undefined}>
            <div className="catalog-compact-bar">
              <div>
                <h1 className="catalog-heading">{headingTitle}</h1>
                <span className="catalog-count-sub">
                  {groupedProducts.length} product(s)
                  {searchQuery ? ` for "${searchQuery}"` : ''}
                </span>
              </div>

              <div className="catalog-controls">
                <select
                  className="select-control select-compact"
                  value={selectedCategory}
                  aria-label="Filter by category"
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSelectedSubCategory('All');
                  }}
                >
                  <option value="All">All Categories</option>
                  {categoriesList.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  className="select-control select-compact"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort products"
                >
                  <option value="featured">Relevance</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>

                {(selectedCategory !== 'All' || selectedSubCategory !== 'All' || searchQuery) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '5px 8px', fontSize: '0.76rem' }}
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedSubCategory('All');
                      setSearchQuery('');
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="skeleton-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div key={n} className="skeleton-card" />
                ))}
              </div>
            ) : groupedProducts.length === 0 ? (
              <div className="card-box" style={{ textAlign: 'center', padding: '40px 16px' }}>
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
              <div className={hasSubSidebar ? 'product-grid-narrow' : 'product-grid'}>
                {groupedProducts.map((grp) => (
                  <ProductCard
                    key={grp.groupKey}
                    group={grp}
                    onOpenOptions={setActiveOptionsGroup}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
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
