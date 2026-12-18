import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../services/firebase';
import { dataService } from '../services/dataService';

const StoreContext = createContext(null);

export const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

export const FREE_DELIVERY_THRESHOLD = 1999;
export const DEMO_DELIVERY_CHARGE = 99;

const EMPTY_PROFILE = {
  name: '',
  phone: '',
  address: '',
  village: '',
  pincode: '',
};

export const phoneToAuthEmail = (phone) => `${phone.trim()}@customer.dewasimart.local`;
export const authEmailToPhone = (email = '') =>
  email.endsWith('@customer.dewasimart.local')
    ? email.replace('@customer.dewasimart.local', '')
    : '';

function parseHash() {
  const hash = window.location.hash || '';
  if (hash === '#/admin') return { route: 'admin', productId: null };
  if (hash === '#/orders') return { route: 'account', productId: null };
  if (hash === '#/checkout') return { route: 'checkout', productId: null };
  if (hash === '#/catalog') return { route: 'catalog', productId: null };
  if (hash.startsWith('#/product/')) {
    return { route: 'product', productId: hash.replace('#/product/', '') };
  }
  return { route: 'home', productId: null };
}

function routeToHash(nextRoute, productId) {
  if (nextRoute === 'admin') return '#/admin';
  if (nextRoute === 'account') return '#/orders';
  if (nextRoute === 'checkout') return '#/checkout';
  if (nextRoute === 'catalog') return '#/catalog';
  if (nextRoute === 'product' && productId) return `#/product/${productId}`;
  return '#/';
}

export function StoreProvider({ children }) {
  const initialHash = parseHash();

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState(() => dataService.loadMyOrders());
  const [adminOrders, setAdminOrders] = useState([]);
  const [adminUser, setAdminUser] = useState(null);
  const [customerUser, setCustomerUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [cart, setCart] = useState(() => dataService.loadCart());
  const [customerProfile, setCustomerProfile] = useState(() => dataService.loadCustomerProfile());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [route, setRoute] = useState(initialHash.route);
  const [selectedProductId, setSelectedProductId] = useState(initialHash.productId);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [lastOrder, setLastOrder] = useState(() => dataService.loadLastOrder());

  const showToast = (message) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setRoute(parsed.route);
      if (parsed.productId) {
        setSelectedProductId(parsed.productId);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    setError('');
    try {
      const loadedProducts = await dataService.getProducts();
      setProducts(loadedProducts);
    } catch (err) {
      console.error('Products load error:', err);
      setError(err.message || 'Unable to load store products. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const loadAdminOrders = async () => {
    try {
      const loaded = await dataService.getOrders();
      setAdminOrders(loaded);
    } catch (err) {
      console.error('Admin orders load error:', err);
      showToast('Could not load orders from cloud.');
    }
  };

  const loadCustomerCloudData = async (user) => {
    const phoneFromAuth = authEmailToPhone(user.email || '');
    let cloudProfile = null;
    let cloudOrders = [];

    try {
      cloudProfile = await dataService.getCustomerProfileCloud(user.uid);
    } catch (err) {
      console.error('Customer profile cloud error:', err);
    }

    try {
      cloudOrders = await dataService.getCustomerOrders(user.uid);
    } catch (err) {
      console.error('Customer orders cloud error:', err);
      showToast('Could not sync cloud orders. Please check Firestore Rules.');
    }

    const nextProfile = {
      name: cloudProfile?.name || user.displayName || '',
      phone: cloudProfile?.phone || phoneFromAuth || '',
      address: cloudProfile?.address || '',
      village: cloudProfile?.village || '',
      pincode: cloudProfile?.pincode || '',
    };

    setCustomerProfile(nextProfile);
    dataService.saveCustomerProfile(nextProfile);
    setOrders(cloudOrders);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const isAdmin = user?.email === 'dewasimart@gmail.com';
      setAdminUser(isAdmin ? user : null);
      setCustomerUser(user || null);

      if (user) {
        await loadCustomerCloudData(user);
        if (isAdmin) {
          await loadAdminOrders();
        } else {
          setAdminOrders([]);
        }
      } else {
        setAdminOrders([]);
        setOrders(dataService.loadMyOrders());
        setCustomerProfile(dataService.loadCustomerProfile());
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    dataService.saveCart(cart);
  }, [cart]);

  const navigate = (nextRoute, options = {}) => {
    const nextProdId = options.productId !== undefined ? options.productId : selectedProductId;
    if (options.category !== undefined) setSelectedCategory(options.category);
    if (options.productId !== undefined) setSelectedProductId(options.productId);
    if (options.search !== undefined) setSearchQuery(options.search);

    const targetHash = routeToHash(nextRoute, nextProdId);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartItemsDetailed = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          ...item,
          product,
          lineTotal: product.price * item.quantity,
        };
      })
      .filter(Boolean);
  }, [cart, products]);

  const cartCount = useMemo(
    () => cartItemsDetailed.reduce((sum, item) => sum + item.quantity, 0),
    [cartItemsDetailed]
  );

  const cartSubtotal = useMemo(
    () => cartItemsDetailed.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartItemsDetailed]
  );

  const deliveryFee =
    cartSubtotal === 0 || cartSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DEMO_DELIVERY_CHARGE;

  const cartTotal = cartSubtotal + deliveryFee;

  const addToCart = (productId, qty = 1) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    if (product.stock <= 0) {
      showToast('This item is currently out of stock.');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + qty);
        if (nextQty === existing.quantity) {
          showToast(`Maximum available stock (${product.stock}) reached.`);
          return prev;
        }
        showToast(`Updated quantity for ${product.name}`);
        return prev.map((i) => (i.productId === productId ? { ...i, quantity: nextQty } : i));
      }
      showToast(`Added ${product.name} to cart`);
      return [...prev, { productId, quantity: Math.min(product.stock, qty) }];
    });
  };

  const updateCartQty = (productId, nextQty) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    if (nextQty <= 0) {
      removeFromCart(productId);
      return;
    }
    const clamped = Math.min(product.stock, nextQty);
    if (nextQty > product.stock) {
      showToast(`Only ${product.stock} unit(s) available in stock.`);
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: clamped } : i))
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    showToast('Removed item from cart');
  };

  const clearCart = () => setCart([]);

  const clearLastOrder = () => {
    dataService.clearLastOrder();
    setLastOrder(null);
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    showToast(`Welcome, ${cred.user.displayName || 'Customer'}!`);
    return cred.user;
  };

  const loginWithPhone = async (phone, password) => {
    const cred = await signInWithEmailAndPassword(auth, phoneToAuthEmail(phone), password);
    showToast(`Signed in with ${phone}`);
    return cred.user;
  };

  const registerWithPhone = async ({ name, phone, password }) => {
    const cred = await createUserWithEmailAndPassword(auth, phoneToAuthEmail(phone), password);
    const profile = {
      name: name.trim(),
      phone: phone.trim(),
      address: '',
      village: '',
      pincode: '',
    };
    await dataService.saveCustomerProfileCloud(cred.user.uid, profile);
    dataService.saveCustomerProfile(profile);
    setCustomerProfile(profile);
    showToast('Account created & signed in!');
    return cred.user;
  };

  const logoutCustomer = async () => {
    await signOut(auth);
    dataService.clearLocalCustomerData();
    setOrders([]);
    setCustomerProfile(EMPTY_PROFILE);
    setLastOrder(null);
    showToast('Signed out');
  };

  const placeOrder = async ({ customer, paymentMethod }) => {
    const items = cartItemsDetailed.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      unit: item.product.unit,
      price: item.product.price,
      quantity: item.quantity,
    }));

    const payload = {
      customer,
      items,
      subtotal: cartSubtotal,
      deliveryFee,
      total: cartTotal,
      paymentMethod,
      status: paymentMethod === 'WhatsApp Order' ? 'WhatsApp Pending' : 'Pending Confirmation',
    };

    const { newOrder } = await dataService.createOrder(payload, customerUser?.uid || null);
    dataService.saveCustomerProfile(customer);
    setCustomerProfile(customer);

    if (customerUser) {
      const refreshed = await dataService.getCustomerOrders(customerUser.uid);
      setOrders(refreshed);
    } else {
      setOrders(dataService.loadMyOrders());
    }

    setLastOrder(newOrder);
    clearCart();
    if (adminUser) {
      loadAdminOrders();
    }
    return newOrder;
  };

  const saveProductAdmin = async (product) => {
    const updated = await dataService.saveProduct(product);
    setProducts(updated);
    showToast('Product saved to cloud');
  };

  const deleteProductAdmin = async (productId) => {
    const updated = await dataService.deleteProduct(productId);
    setProducts(updated);
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    showToast('Product deleted from cloud');
  };

  const updateOrderStatusAdmin = async (orderId, status) => {
    const updated = await dataService.updateOrderStatus(orderId, status);
    setAdminOrders(updated);
    showToast(`Order ${orderId} marked as ${status}`);
  };

  const updateOrderDetailsAdmin = async (orderId, fields) => {
    const updated = await dataService.updateOrderDetails(orderId, fields);
    setAdminOrders(updated);
    showToast(`Bill ${orderId} updated`);
  };

  const recordKhataPaymentsAdmin = async (billUpdates) => {
    const updated = await dataService.recordBillPayments(billUpdates);
    setAdminOrders(updated);
    showToast('Payment recorded to Khata!');
  };

  const createCounterBillAdmin = async (billPayload, deductStock = true) => {
    const { newOrder, orders: updatedOrders, products: updatedProducts } =
      await dataService.createCounterBill(billPayload, deductStock);
    setAdminOrders(updatedOrders);
    setProducts(updatedProducts);
    showToast(`Counter bill ${newOrder.id} saved!`);
    return newOrder;
  };

  const deleteOrderAdmin = async (orderId) => {
    const updated = await dataService.deleteOrder(orderId);
    setAdminOrders(updated);
    showToast(`Order ${orderId} deleted`);
  };

  const resetCatalogAdmin = async () => {
    const fresh = await dataService.resetDemoCatalog();
    setProducts(fresh);
    showToast('Default catalog uploaded to cloud');
  };

  const value = {
    products,
    orders,
    adminOrders,
    adminUser,
    customerUser,
    authLoading,
    cart,
    cartItemsDetailed,
    cartCount,
    cartSubtotal,
    deliveryFee,
    cartTotal,
    customerProfile,
    loading,
    error,
    toast,
    route,
    selectedProductId,
    selectedCategory,
    searchQuery,
    cartOpen,
    lastOrder,
    setCartOpen,
    setSearchQuery,
    setSelectedCategory,
    navigate,
    loadInitialData,
    loadAdminOrders,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    clearLastOrder,
    loginWithGoogle,
    loginWithPhone,
    registerWithPhone,
    logoutCustomer,
    placeOrder,
    saveProductAdmin,
    deleteProductAdmin,
    updateOrderStatusAdmin,
    updateOrderDetailsAdmin,
    recordKhataPaymentsAdmin,
    createCounterBillAdmin,
    deleteOrderAdmin,
    resetCatalogAdmin,
    showToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
