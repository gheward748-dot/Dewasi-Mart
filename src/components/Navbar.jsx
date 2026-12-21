import React, { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { CartIcon, CloseIcon, SearchIcon, UserIcon } from './Icons';

export default function Navbar() {
  const {
    categoriesList,
    cartCount,
    setCartOpen,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    customerUser,
    navigate,
    route,
    showToast,
  } = useStore();

  const [canInstall, setCanInstall] = useState(() => Boolean(window.__dmInstallPrompt));
  const [isInstalled, setIsInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches
  );

  useEffect(() => {
    const onReady = () => setCanInstall(true);
    const onInstalled = () => {
      setCanInstall(false);
      setIsInstalled(true);
      showToast('DEWASI MART app installed!');
    };
    window.addEventListener('dm-install-ready', onReady);
    window.addEventListener('dm-app-installed', onInstalled);
    return () => {
      window.removeEventListener('dm-install-ready', onReady);
      window.removeEventListener('dm-app-installed', onInstalled);
    };
  }, [showToast]);

  const handleInstallClick = async () => {
    const promptEvent = window.__dmInstallPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        window.__dmInstallPrompt = null;
        setCanInstall(false);
      }
    } else {
      showToast('To install: tap your browser menu (⋮ or Share) and select "Install app" or "Add to Home Screen".');
    }
  };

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
              <img
                src="./icon-192.png"
                alt="DEWASI MART"
                className="brand-logo"
              />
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
              {!isInstalled && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleInstallClick}
                  title="Install DEWASI MART App"
                  aria-label="Install DEWASI MART App"
                  style={
                    canInstall
                      ? { borderColor: 'var(--green)', color: 'var(--green-dark)' }
                      : undefined
                  }
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span className="icon-btn-label">Install App</span>
                </button>
              )}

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
              {categoriesList.map((cat) => (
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
