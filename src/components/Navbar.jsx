import React from 'react';
import { CATEGORIES } from '../data/demoData';
import { useStore } from '../context/StoreContext';
import { CartIcon, CloseIcon, SearchIcon, UserIcon } from './Icons';

export default function Navbar() {
  const {
    cartCount,
    setCartOpen,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    customerUser,
    navigate,
    route,
  } = useStore();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    navigate('catalog', { category: 'All', search: searchQuery });
  };

  return (
    <>
      <div className="top-strip">
        Rajasthan Building, Hardware &amp; Daily Utility Store &bull;{' '}
        <span>Genuine Quality Products</span> &bull; COD &amp; WhatsApp Ordering
      </div>

      <header className="navbar">
        <div className="container">
          <div className="navbar-inner">
            <button
              type="button"
              className="brand"
              onClick={() => navigate('home', { category: 'All', search: '' })}
              style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
            >
              <div className="brand-mark">DM</div>
              <div className="brand-text-wrap">
                <span className="brand-name">DEWASI MART</span>
                <span className="brand-sub">Rajasthan Retail &amp; Hardware</span>
              </div>
            </button>

            <form className="search-form desktop-search" onSubmit={handleSearchSubmit}>
              <input
                type="text"
                className="search-input"
                placeholder="Search paints, CPVC pipes, switches, water tanks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search products"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <CloseIcon size={15} />
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm" aria-label="Search">
                <SearchIcon size={15} />
              </button>
            </form>

            <div className="nav-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={() => navigate('account')}
                aria-label="Customer account and orders"
              >
                <UserIcon size={18} />
                <span className="icon-btn-label">
                  {customerUser ? 'My Orders' : 'Login / Orders'}
                </span>
              </button>

              <button
                type="button"
                className="icon-btn cart-btn"
                onClick={() => setCartOpen(true)}
                aria-label="Open shopping cart"
              >
                <CartIcon size={18} />
                <span className="icon-btn-label">Cart</span>
                <span className="cart-badge">{cartCount}</span>
              </button>
            </div>
          </div>

          <div className="mobile-search-row">
            <form className="search-form" onSubmit={handleSearchSubmit}>
              <input
                type="text"
                className="search-input"
                placeholder="Search hardware, paints, pipes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search products mobile"
              />
              <button type="submit" className="btn btn-primary btn-sm" aria-label="Search">
                <SearchIcon size={15} />
              </button>
            </form>
          </div>
        </div>

        <nav className="category-strip" aria-label="Product categories">
          <div className="container">
            <div className="category-strip-inner">
              <button
                type="button"
                className={`cat-pill ${
                  route === 'catalog' && selectedCategory === 'All' ? 'active' : ''
                }`}
                onClick={() => navigate('catalog', { category: 'All' })}
              >
                All Products
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-pill ${
                    route === 'catalog' && selectedCategory === cat.name ? 'active' : ''
                  }`}
                  onClick={() => navigate('catalog', { category: cat.name })}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </nav>
      </header>
    </>
  );
}
