import React, { useState } from 'react';
import { formatINR, StoreProvider, useStore } from './context/StoreContext';
import Navbar from './components/Navbar';
import CartDrawer from './components/CartDrawer';
import Footer from './components/Footer';
import LoginModal from './components/LoginModal';
import { CartIcon } from './components/Icons';
import HomePage from './pages/HomePage';
import CatalogPage from './pages/CatalogPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import AccountPage from './pages/AccountPage';
import AdminDashboard from './pages/AdminDashboard';
import KarigarPortalPage from './pages/KarigarPortalPage';

function AppShell() {
  const {
    route,
    toast,
    cartCount,
    cartTotal,
    cartOpen,
    setCartOpen,
    customerUser,
    authLoading,
  } = useStore();

  const [loginDismissed, setLoginDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('dm_login_prompt_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleSkipLogin = () => {
    try {
      sessionStorage.setItem('dm_login_prompt_dismissed', '1');
    } catch {
      // ignore storage errors
    }
    setLoginDismissed(true);
  };

  if (route === 'admin') {
    return (
      <>
        <AdminDashboard />
        {toast && <div className="toast-container">{toast}</div>}
      </>
    );
  }

  if (route === 'karigar') {
    return (
      <>
        <KarigarPortalPage />
        {toast && <div className="toast-container">{toast}</div>}
      </>
    );
  }

  const showWelcomeLogin =
    route !== 'account' && !authLoading && !customerUser && !loginDismissed;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <main style={{ flex: 1 }}>
        {route === 'home' && <HomePage />}
        {route === 'catalog' && <CatalogPage />}
        {route === 'product' && <ProductDetailPage />}
        {route === 'checkout' && <CheckoutPage />}
        {route === 'account' && <AccountPage />}
      </main>
      <Footer />
      <CartDrawer />

      {showWelcomeLogin && <LoginModal onSkip={handleSkipLogin} />}

      {cartCount > 0 && !cartOpen && route !== 'checkout' && (
        <div
          className="mobile-cart-bar"
          role="region"
          aria-label="Quick cart summary"
          onClick={() => setCartOpen(true)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CartIcon size={20} />
            <div>
              <div style={{ fontSize: '0.76rem', opacity: 0.9, lineHeight: 1.2 }}>
                {cartCount} {cartCount === 1 ? 'item' : 'items'} in cart
              </div>
              <strong style={{ fontSize: '1rem', lineHeight: 1.2 }}>
                {formatINR(cartTotal)}
              </strong>
            </div>
          </div>
          <span
            style={{
              background: '#ffffff',
              color: 'var(--green-dark)',
              fontWeight: 700,
              fontSize: '0.84rem',
              padding: '7px 13px',
              borderRadius: '8px',
              whiteSpace: 'nowrap',
            }}
          >
            View Cart &rarr;
          </span>
        </div>
      )}

      {toast && <div className="toast-container">{toast}</div>}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}