import React from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import Navbar from './components/Navbar';
import CartDrawer from './components/CartDrawer';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import CatalogPage from './pages/CatalogPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import AccountPage from './pages/AccountPage';
import AdminDashboard from './pages/AdminDashboard';

function AppShell() {
  const { route, toast } = useStore();

  // Separate Admin portal — never exposes admin controls inside the customer storefront
  if (route === 'admin') {
    return (
      <>
        <AdminDashboard />
        {toast && <div className="toast-container">{toast}</div>}
      </>
    );
  }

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