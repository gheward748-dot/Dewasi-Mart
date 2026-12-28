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
import { CATEGORIES, PAINT_SUBCATEGORIES } from '../data/demoData';
import {
  buildKarigarSummaries,
  calculateBillKarigarReward,
  DEFAULT_LOYALTY_SETTINGS,
} from '../utils/karigarLoyalty';

const StoreContext = createContext(null);

export const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

export const FREE_DELIVERY_THRESHOLD = 1999;
export const DEMO_DELIVERY_CHARGE = 99;

const EMPTY_PROFILE = { name: '', phone: '', address: '', village: '', pincode: '' };

const DEFAULT_ACCOUNTING = {
  openingCash: 0,
  openingBank: 0,
  furnitureAssets: 0,
  equipmentAssets: 0,
  otherAssets: 0,
  bankLoans: 0,
  otherLiabilities: 0,
  openingCapital: 0,
};

export const phoneToAuthEmail = (phone) => `${phone.trim()}@customer.dewasimart.local`;
export const authEmailToPhone = (email = '') =>
  email.endsWith('@customer.dewasimart.local')
    ? email.replace('@customer.dewasimart.local', '')
    : '';

function calcFromList(listPrice, discPct, isBasicPlusGst = false, gstPct = 18) {
  const base = Math.max(0, Number(listPrice) || 0);
  const disc = Math.min(99, Math.max(0, Number(discPct) || 0));
  const afterDisc = base * (1 - disc / 100);
  const finalVal = isBasicPlusGst
    ? afterDisc * (1 + Math.max(0, Number(gstPct) || 0) / 100)
    : afterDisc;
  return Math.round(finalVal);
}

function parseHash() {
  const hash = window.location.hash || '';
  if (hash === '#/admin') return { route: 'admin', productId: null };
  if (hash === '#/karigar') return { route: 'karigar', productId: null };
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
  if (nextRoute === 'karigar') return '#/karigar';
  if (nextRoute === 'account') return '#/orders';
  if (nextRoute === 'checkout') return '#/checkout';
  if (nextRoute === 'catalog') return '#/catalog';
  if (nextRoute === 'product' && productId) return `#/product/${productId}`;
  return '#/';
}

export function StoreProvider({ children }) {
  const initialHash = parseHash();

  const [products, setProducts] = useState([]);
  const [storefrontMedia, setStorefrontMedia] = useState({
    categories: {},
    subCategories: {},
    subSubCategoryList: [],
  });
  const [pricingRules, setPricingRules] = useState({});
  const [orders, setOrders] = useState(() => dataService.loadMyOrders());
  const [adminOrders, setAdminOrders] = useState([]);
  const [adminPurchases, setAdminPurchases] = useState([]);
  const [adminReturns, setAdminReturns] = useState([]);
  const [adminExpenses, setAdminExpenses] = useState([]);
  const [inventorySnapshots, setInventorySnapshots] = useState([]);

  const [karigars, setKarigars] = useState([]);
  const [karigarPoints, setKarigarPoints] = useState([]);
  const [karigarRedemptions, setKarigarRedemptions] = useState([]);
  const [karigarRegistrations, setKarigarRegistrations] = useState([]);
  const [karigarRedeemRequests, setKarigarRedeemRequests] = useState([]);
  const [loyaltySettings, setLoyaltySettings] = useState(DEFAULT_LOYALTY_SETTINGS);

  const [karigarMyRegistration, setKarigarMyRegistration] = useState(null);
  const [karigarMyPortal, setKarigarMyPortal] = useState(null);
  const [karigarMyRequests, setKarigarMyRequests] = useState([]);

  const [accountingSettings, setAccountingSettings] = useState(DEFAULT_ACCOUNTING);
  const [aiSettings, setAiSettings] = useState({ geminiApiKey: '' });
  const [adminUser, setAdminUser] = useState(null);
  const [customerUser, setCustomerUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [ownerPasswordSet, setOwnerPasswordSet] = useState(false);
  const [storedOwnerPassword, setStoredOwnerPassword] = useState('');
  const [ownerUnlockedUntil, setOwnerUnlockedUntil] = useState(0);

  const [cart, setCart] = useState(() => dataService.loadCart());
  const [customerProfile, setCustomerProfile] = useState(() => dataService.loadCustomerProfile());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [route, setRoute] = useState(initialHash.route);
  const [selectedProductId, setSelectedProductId] = useState(initialHash.productId);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSubCategory, setSelectedSubCategory] = useState('All');
  const [selectedSubSubCategory, setSelectedSubSubCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [lastOrder, setLastOrder] = useState(() => dataService.loadLastOrder());

  const isOwnerUnlocked = ownerUnlockedUntil > Date.now();

  const categoriesList = useMemo(() => {
    if (Array.isArray(storefrontMedia?.categoryList) && storefrontMedia.categoryList.length > 0) {
      return storefrontMedia.categoryList;
    }
    return CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      imageUrl: storefrontMedia?.categories?.[c.name] || '',
    }));
  }, [storefrontMedia]);

  const subCategoriesList = useMemo(() => {
    if (
      Array.isArray(storefrontMedia?.subCategoryList) &&
      storefrontMedia.subCategoryList.length > 0
    ) {
      return storefrontMedia.subCategoryList;
    }
    return PAINT_SUBCATEGORIES.map((s) => ({
      id: s.id,
      name: s.name,
      label: s.label,
      parentCategory: 'Paints',
      imageUrl: storefrontMedia?.subCategories?.[s.name] || '',
    }));
  }, [storefrontMedia]);

  const subSubCategoriesList = useMemo(() => {
    return Array.isArray(storefrontMedia?.subSubCategoryList)
      ? storefrontMedia.subSubCategoryList
      : [];
  }, [storefrontMedia]);

  const showToast = (message) => setToast(message);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setRoute(parsed.route);
      if (parsed.productId) setSelectedProductId(parsed.productId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const syncApprovedKarigarPortals = async (overrides = {}) => {
    const nextKarigars = overrides.karigars ?? karigars;
    const nextPoints = overrides.karigarPoints ?? karigarPoints;
    const nextReds = overrides.karigarRedemptions ?? karigarRedemptions;
    const nextOrders = overrides.orders ?? adminOrders;
    const nextProds = overrides.products ?? products;
    const nextReturns = overrides.returns ?? adminReturns;
    const nextSettings = overrides.loyaltySettings ?? loyaltySettings;

    const approvedKarigars = nextKarigars.filter((k) => Boolean(k.approvedUid));
    if (approvedKarigars.length === 0) return;

    const summaries = buildKarigarSummaries({
      karigars: nextKarigars,
      karigarPoints: nextPoints,
      karigarRedemptions: nextReds,
      orders: nextOrders,
      products: nextProds,
      returns: nextReturns,
      loyaltySettings: nextSettings,
    });

    const ptsPerRs = Math.max(0.01, Number(nextSettings?.pointsPerRupee ?? 1) || 1);

    await Promise.all(
      summaries
        .filter((k) => Boolean(k.approvedUid))
        .map((k) =>
          dataService
            .saveKarigarPortal(k.approvedUid, {
              uid: k.approvedUid,
              karigarId: k.id,
              name: k.name,
              trade: k.trade || 'Painter',
              unlockedPoints: k.unlockedPoints,
              pendingPoints: k.pendingPoints,
              totalEarnedPoints: (Number(k.unlockedPoints) || 0) + (Number(k.pendingPoints) || 0),
              redeemedPoints: k.redeemedPoints,
              availablePoints: k.availablePoints,
              availableRupees: k.availableRupees,
              totalPayoutRupees: k.totalPayoutRupees,
              ptsPerRs,
              giftMilestones: Array.isArray(nextSettings?.giftMilestones)
                ? nextSettings.giftMilestones
                : null,
              entries: k.entries.map((e) => ({
                ref: e.orderId,
                date: e.orderDate,
                points: e.effectivePoints,
                returnedPoints: e.returnedPoints || 0,
                status: e.effectiveStatus,
              })),
            })
            .catch(() => {})
        )
    );
  };

  const loadInitialData = async () => {
    setLoading(true);
    setError('');
    try {
      const [loadedProducts, media] = await Promise.all([
        dataService.getProducts(),
        dataService.getStorefrontMedia(),
      ]);
      setProducts(loadedProducts);
      if (media) {
        setStorefrontMedia({
          categories: media.categories || {},
          subCategories: media.subCategories || {},
          categoryList: media.categoryList || null,
          subCategoryList: media.subCategoryList || null,
          subSubCategoryList: media.subSubCategoryList || [],
        });
      }
    } catch (err) {
      console.error('Products load error:', err);
      setError(err.message || 'Unable to load store products. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const loadKarigarPortalData = async (uid) => {
    if (!uid) return;
    try {
      const [reg, portal, reqs] = await Promise.all([
        dataService.getMyKarigarRegistration(uid),
        dataService.getMyKarigarPortal(uid),
        dataService.getMyKarigarRedeemRequests(uid),
      ]);
      setKarigarMyRegistration(reg);
      setKarigarMyPortal(portal);
      setKarigarMyRequests(reqs);
    } catch (err) {
      console.error('Karigar portal load error:', err);
    }
  };

  const loadAdminSuiteData = async () => {
    try {
      const [
        loadedOrders,
        loadedPurchases,
        loadedReturns,
        loadedExpenses,
        sec,
        acct,
        latestProds,
        loadedKarigars,
        loadedKarigarPts,
        loadedKarigarReds,
        loyalCfg,
        loadedRegs,
        loadedReqs,
        loadedPricingRules,
        loadedAiSettings,
      ] = await Promise.all([
        dataService.getOrders(),
        dataService.getPurchases(),
        dataService.getReturns(),
        dataService.getExpenses(),
        dataService.getOwnerSecuritySettings(),
        dataService.getAccountingSettings(),
        dataService.getProducts(),
        dataService.getKarigars(),
        dataService.getKarigarPoints(),
        dataService.getKarigarRedemptions(),
        dataService.getLoyaltySettings(),
        dataService.getAllKarigarRegistrations(),
        dataService.getAllKarigarRedeemRequests(),
        dataService.getPricingRules(),
        dataService.getAiSettings(),
      ]);

      setAdminOrders(loadedOrders);
      setAdminPurchases(loadedPurchases);
      setAdminReturns(loadedReturns);
      setAdminExpenses(loadedExpenses);
      setProducts(latestProds);
      setKarigars(loadedKarigars);
      setKarigarPoints(loadedKarigarPts);
      setKarigarRedemptions(loadedKarigarReds);
      setKarigarRegistrations(loadedRegs);
      setKarigarRedeemRequests(loadedReqs);
      setPricingRules(loadedPricingRules || {});
      setAiSettings(loadedAiSettings || { geminiApiKey: '' });

      const activeSettings = loyalCfg
        ? { ...DEFAULT_LOYALTY_SETTINGS, ...loyalCfg }
        : DEFAULT_LOYALTY_SETTINGS;
      setLoyaltySettings(activeSettings);

      const snaps = await dataService.saveTodayInventorySnapshot(latestProds);
      setInventorySnapshots(snaps);

      await syncApprovedKarigarPortals({
        karigars: loadedKarigars,
        karigarPoints: loadedKarigarPts,
        karigarRedemptions: loadedKarigarReds,
        orders: loadedOrders,
        products: latestProds,
        returns: loadedReturns,
        loyaltySettings: activeSettings,
      });

      if (sec?.ownerPassword) {
        setOwnerPasswordSet(true);
        setStoredOwnerPassword(sec.ownerPassword);
      } else {
        setOwnerPasswordSet(false);
        setStoredOwnerPassword('');
      }
      if (acct) setAccountingSettings({ ...DEFAULT_ACCOUNTING, ...acct });
    } catch (err) {
      console.error('Admin suite load error:', err);
      showToast('Could not load all admin cloud records. Check Firestore Rules.');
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
        await Promise.all([loadCustomerCloudData(user), loadKarigarPortalData(user.uid)]);
        if (isAdmin) {
          await loadAdminSuiteData();
        } else {
          setAdminOrders([]);
          setAdminPurchases([]);
          setAdminReturns([]);
          setAdminExpenses([]);
          setInventorySnapshots([]);
          setKarigars([]);
          setKarigarPoints([]);
          setKarigarRedemptions([]);
          setKarigarRegistrations([]);
          setKarigarRedeemRequests([]);
          setPricingRules({});
          setAiSettings({ geminiApiKey: '' });
          setOwnerUnlockedUntil(0);
        }
      } else {
        setAdminOrders([]);
        setAdminPurchases([]);
        setAdminReturns([]);
        setAdminExpenses([]);
        setInventorySnapshots([]);
        setKarigars([]);
        setKarigarPoints([]);
        setKarigarRedemptions([]);
        setKarigarRegistrations([]);
        setKarigarRedeemRequests([]);
        setPricingRules({});
        setAiSettings({ geminiApiKey: '' });
        setKarigarMyRegistration(null);
        setKarigarMyPortal(null);
        setKarigarMyRequests([]);
        setOwnerUnlockedUntil(0);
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
    if (options.category !== undefined) {
      setSelectedCategory(options.category);
      if (options.subCategory === undefined) setSelectedSubCategory('All');
      if (options.subSubCategory === undefined) setSelectedSubSubCategory('All');
    }
    if (options.subCategory !== undefined) {
      setSelectedSubCategory(options.subCategory);
      if (options.subSubCategory === undefined) setSelectedSubSubCategory('All');
    }
    if (options.subSubCategory !== undefined) {
      setSelectedSubSubCategory(options.subSubCategory);
    }
    if (options.productId !== undefined) setSelectedProductId(options.productId);
    if (options.search !== undefined) setSearchQuery(options.search);

    const targetHash = routeToHash(nextRoute, nextProdId);
    if (window.location.hash !== targetHash) window.location.hash = targetHash;
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartItemsDetailed = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        const variant =
          item.variantId && Array.isArray(product.variants)
            ? product.variants.find((v) => v.id === item.variantId) || null
            : null;
        const effectivePrice = variant ? Number(variant.price) : Number(product.price);
        const effectiveUnit = variant ? variant.unit : product.unit;
        const effectiveCost = variant
          ? Number(variant.purchasePrice || product.purchasePrice || 0)
          : Number(product.purchasePrice || 0);
        const effectiveStock = variant
          ? Number(variant.stock ?? product.stock ?? 0)
          : Number(product.stock ?? 0);
        const resolvedProduct = variant
          ? {
              ...product,
              price: effectivePrice,
              mrp: Number(variant.mrp) || effectivePrice,
              unit: effectiveUnit,
              purchasePrice: effectiveCost,
              stock: effectiveStock,
            }
          : product;

        return {
          ...item,
          variantId: variant ? variant.id : null,
          cartKey: variant ? `${product.id}__${variant.id}` : product.id,
          product: resolvedProduct,
          lineTotal: effectivePrice * item.quantity,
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

  const addToCart = (productId, qty = 1, variantId = null) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const variant =
      variantId && Array.isArray(product.variants)
        ? product.variants.find((v) => v.id === variantId) || null
        : null;
    const stockVal = variant ? Number(variant.stock ?? product.stock ?? 0) : Number(product.stock ?? 0);
    const hasStockCap = stockVal > 0;
    const normVarId = variant ? variant.id : null;
    const labelSuffix = variant ? ` (${variant.unit})` : '';

    setCart((prev) => {
      const existing = prev.find(
        (i) => i.productId === productId && (i.variantId || null) === normVarId
      );
      if (existing) {
        const rawNext = existing.quantity + qty;
        const nextQty = hasStockCap ? Math.min(stockVal, rawNext) : rawNext;
        if (nextQty === existing.quantity) {
          showToast(`Maximum available quantity (${stockVal}) reached.`);
          return prev;
        }
        showToast(`Updated quantity for ${product.name}${labelSuffix}`);
        return prev.map((i) =>
          i.productId === productId && (i.variantId || null) === normVarId
            ? { ...i, quantity: nextQty }
            : i
        );
      }
      showToast(`Added ${product.name}${labelSuffix} to cart`);
      const initialQty = hasStockCap ? Math.min(stockVal, qty) : qty;
      return [
        ...prev,
        { productId, ...(normVarId ? { variantId: normVarId } : {}), quantity: initialQty },
      ];
    });
  };

  const updateCartQty = (productId, nextQty, variantId = null) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const normVarId = variantId || null;

    if (nextQty <= 0) {
      removeFromCart(productId, normVarId);
      return;
    }

    const variant =
      normVarId && Array.isArray(product.variants)
        ? product.variants.find((v) => v.id === normVarId) || null
        : null;
    const stockVal = variant ? Number(variant.stock ?? product.stock ?? 0) : Number(product.stock ?? 0);
    const hasStockCap = stockVal > 0;
    const clamped = hasStockCap ? Math.min(stockVal, nextQty) : nextQty;
    if (hasStockCap && nextQty > stockVal) {
      showToast(`Only ${stockVal} unit(s) available in stock.`);
    }
    setCart((prev) =>
      prev.map((i) =>
        i.productId === productId && (i.variantId || null) === normVarId
          ? { ...i, quantity: clamped }
          : i
      )
    );
  };

  const removeFromCart = (productId, variantId = null) => {
    const normVarId = variantId || null;
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && (i.variantId || null) === normVarId))
    );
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
    const profile = { name: name.trim(), phone: phone.trim(), address: '', village: '', pincode: '' };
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
      ...(item.variantId ? { variantId: item.variantId } : {}),
      name: item.product.name,
      unit: item.product.unit,
      price: item.product.price,
      costPrice: Number(item.product.purchasePrice || 0),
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
    if (adminUser) loadAdminSuiteData();
    return newOrder;
  };

  const submitKarigarRegistration = async (fields) => {
    if (!customerUser) throw new Error('Sign in first.');
    const saved = await dataService.submitKarigarRegistration(customerUser.uid, fields);
    setKarigarMyRegistration(saved);
    showToast('Dewasi ID request submitted for Admin approval!');
  };

  const submitKarigarRedeemRequest = async (fields) => {
    if (!customerUser || !karigarMyPortal) throw new Error('Dewasi ID not approved yet.');
    await dataService.submitKarigarRedeemRequest({
      ...fields,
      karigarUid: customerUser.uid,
      karigarId: karigarMyPortal.karigarId,
      karigarName: karigarMyPortal.name,
      karigarPhone: karigarMyRegistration?.phone || '-',
    });
    const reqs = await dataService.getMyKarigarRedeemRequests(customerUser.uid);
    setKarigarMyRequests(reqs);
    showToast('Redemption request sent to DEWASI MART!');
  };

  const setupOrVerifyOwnerPassword = async (enteredPassword) => {
    const clean = enteredPassword.trim();
    if (clean.length < 4) throw new Error('Owner Lock Password must be at least 4 characters.');
    if (!ownerPasswordSet) {
      await dataService.saveOwnerSecurityPassword(clean);
      setStoredOwnerPassword(clean);
      setOwnerPasswordSet(true);
      setOwnerUnlockedUntil(Date.now() + 20 * 60 * 1000);
      showToast('Owner Lock Password created & unlocked for 20 minutes!');
      return true;
    }
    if (clean !== storedOwnerPassword) throw new Error('Incorrect Owner Password.');
    setOwnerUnlockedUntil(Date.now() + 20 * 60 * 1000);
    showToast('Owner access unlocked for 20 minutes');
    return true;
  };

  const lockOwnerAccess = () => {
    setOwnerUnlockedUntil(0);
    showToast('Restricted actions locked');
  };

  const saveAccountingSettingsAdmin = async (fields) => {
    const saved = await dataService.saveAccountingSettings(fields);
    setAccountingSettings((prev) => ({ ...prev, ...saved }));
    showToast('Balance Sheet assets, loans & capital saved to cloud!');
  };

  const saveAiSettingsAdmin = async (fields) => {
    const saved = await dataService.saveAiSettings(fields);
    setAiSettings((prev) => ({ ...prev, ...saved }));
    showToast('AI Settings saved!');
    return saved;
  };

  const quickCreateProductsAdmin = async (newProducts = []) => {
    if (!newProducts.length) return products;
    const updated = await dataService.batchSaveProducts(newProducts);
    setProducts(updated);
    return updated;
  };

  const saveStorefrontMediaAdmin = async ({
    categoryList,
    subCategoryList,
    subSubCategoryList = subSubCategoriesList,
    categoryRenames = [],
    subCategoryRenames = [],
    subSubCategoryRenames = [],
  }) => {
    const categoriesMap = {};
    categoryList.forEach((c) => {
      if (c.imageUrl) categoriesMap[c.name] = c.imageUrl;
    });
    const subCategoriesMap = {};
    subCategoryList.forEach((s) => {
      if (s.imageUrl) subCategoriesMap[s.name] = s.imageUrl;
    });

    const payload = {
      categoryList,
      subCategoryList,
      subSubCategoryList,
      categories: categoriesMap,
      subCategories: subCategoriesMap,
    };
    await dataService.saveStorefrontMedia(payload);
    setStorefrontMedia(payload);

    let updatedProds = products;
    if (categoryRenames.length > 0) updatedProds = await dataService.batchRenameCategory(categoryRenames);
    if (subCategoryRenames.length > 0) updatedProds = await dataService.batchRenameSubCategory(subCategoryRenames);
    if (subSubCategoryRenames.length > 0) updatedProds = await dataService.batchRenameSubSubCategory(subSubCategoryRenames);
    setProducts(updatedProds);
    showToast('Categories, Sub-Sub-Categories & logos saved to cloud!');
  };

  const createPlumbingSubCategoriesAdmin = async (categoryName, presets = []) => {
    const existingSubs = [...subCategoriesList];
    let addedCount = 0;
    presets.forEach((p, idx) => {
      const exists = existingSubs.some(
        (s) =>
          s.parentCategory === categoryName &&
          s.name.toLowerCase() === p.name.toLowerCase()
      );
      if (!exists) {
        addedCount += 1;
        existingSubs.push({
          id: `sub-plm-${Date.now()}-${idx}`,
          name: p.name,
          label: p.label || p.name,
          parentCategory: categoryName,
          imageUrl: '',
        });
      }
    });

    if (addedCount === 0) {
      showToast(`All plumbing sub-categories already exist under ${categoryName}`);
      return;
    }

    await saveStorefrontMediaAdmin({
      categoryList: categoriesList,
      subCategoryList: existingSubs,
      subSubCategoryList: subSubCategoriesList,
    });
    showToast(`Added ${addedCount} plumbing sub-categories!`);
  };

  const savePricingRulesAdmin = async (rules) => {
    const saved = await dataService.savePricingRules(rules);
    setPricingRules(saved);
    showToast('Discount rules saved!');
  };

  const applySubCategoryDiscountsAdmin = async (categoryName, subCategoryName, rule) => {
    const targetSubSub = String(rule.subSubCategory || '').trim().toLowerCase();
    const matching = products.filter((p) => {
      if (p.category !== categoryName || p.subCategory !== subCategoryName) return false;
      if (targetSubSub && String(p.subSubCategory || '').trim().toLowerCase() !== targetSubSub) {
        return false;
      }
      return (
        Number(p.mrp) > 0 ||
        Number(p.listPrice) > 0 ||
        (Array.isArray(p.variants) &&
          p.variants.some((v) => Number(v.listPrice || v.mrp) > 0))
      );
    });

    if (matching.length === 0) {
      showToast('No items with List Price (MRP) found to recalculate.');
      return;
    }

    const updates = matching.map((p) => {
      const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
      let updatedVariants = p.variants || [];

      if (hasVariants) {
        updatedVariants = p.variants.map((v) => {
          const vBase = Number(v.listPrice || v.mrp || 0);
          if (vBase <= 0) return v;
          const vUseBasic = Boolean(v.listPrice) && Boolean(rule.isBasicPlusGst);
          const vBuy = calcFromList(vBase, rule.purchaseDiscPct, vUseBasic, rule.gstPct);
          const vSell = Math.max(1, calcFromList(vBase, rule.sellingDiscPct, vUseBasic, rule.gstPct));
          const vMrp = vUseBasic
            ? Math.round(vBase * (1 + (Number(rule.gstPct) || 18) / 100))
            : Math.round(vBase);
          return {
            ...v,
            purchasePrice: vBuy,
            price: vSell,
            mrp: Math.max(vSell, vMrp),
          };
        });
      }

      const lowestVar =
        updatedVariants.length > 0
          ? [...updatedVariants].sort((a, b) => Number(a.price) - Number(b.price))[0]
          : null;

      const baseList = Number(p.listPrice || p.mrp || 0);
      const useBasic = Boolean(p.listPrice) && Boolean(rule.isBasicPlusGst);
      const buyPrice =
        baseList > 0
          ? calcFromList(baseList, rule.purchaseDiscPct, useBasic, rule.gstPct)
          : Number(lowestVar?.purchasePrice || p.purchasePrice || 0);
      const sellPrice =
        baseList > 0
          ? Math.max(1, calcFromList(baseList, rule.sellingDiscPct, useBasic, rule.gstPct))
          : Number(lowestVar?.price || p.price || 1);
      const mrpVal =
        baseList > 0
          ? useBasic
            ? Math.round(baseList * (1 + (Number(rule.gstPct) || 18) / 100))
            : Math.round(baseList)
          : Number(lowestVar?.mrp || p.mrp || sellPrice);

      return {
        id: p.id,
        fields: {
          purchasePrice: lowestVar ? Number(lowestVar.purchasePrice) : buyPrice,
          price: lowestVar ? Number(lowestVar.price) : sellPrice,
          mrp: lowestVar ? Number(lowestVar.mrp) : Math.max(sellPrice, mrpVal),
          purchaseDiscPct: Number(rule.purchaseDiscPct) || 0,
          sellingDiscPct: Number(rule.sellingDiscPct) || 0,
          ...(hasVariants ? { variants: updatedVariants } : {}),
        },
      };
    });

    const updated = await dataService.batchUpdateProductPrices(updates);
    setProducts(updated);
    const snaps = await dataService.saveTodayInventorySnapshot(updated);
    setInventorySnapshots(snaps);
    showToast(
      `Updated prices for ${updates.length} item(s)${
        rule.subSubCategory ? ` (${rule.subSubCategory})` : ''
      } in ${subCategoryName}!`
    );
  };

  const bulkAddProductsAdmin = async (newProducts) => {
    const updated = await dataService.batchSaveProducts(newProducts);
    setProducts(updated);
    const snaps = await dataService.saveTodayInventorySnapshot(updated);
    setInventorySnapshots(snaps);
    showToast(`Saved ${newProducts.length} product(s) to store!`);
  };

  const bulkSetCategoryGstAdmin = async (categoryName, gstRate) => {
    const updated = await dataService.bulkUpdateCategoryGst(categoryName, gstRate);
    setProducts(updated);
    const snaps = await dataService.saveTodayInventorySnapshot(updated);
    setInventorySnapshots(snaps);
    showToast(`Applied ${gstRate}% GST tag to ${categoryName}`);
  };

  const saveProductAdmin = async (product) => {
    const updated = await dataService.saveProduct(product);
    setProducts(updated);
    const snaps = await dataService.saveTodayInventorySnapshot(updated);
    setInventorySnapshots(snaps);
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
    await syncApprovedKarigarPortals({ orders: updated });
    showToast(`Order ${orderId} marked as ${status}`);
  };

  const updateOrderDetailsAdmin = async (orderId, fields) => {
    const updated = await dataService.updateOrderDetails(orderId, fields);
    setAdminOrders(updated);
    await syncApprovedKarigarPortals({ orders: updated });
    showToast(`Bill ${orderId} updated`);
  };

  const recordKhataPaymentsAdmin = async (billUpdates) => {
    const updated = await dataService.recordBillPayments(billUpdates);
    setAdminOrders(updated);
    await syncApprovedKarigarPortals({ orders: updated });
    showToast('Payment recorded to Khata!');
  };

  const recordSupplierPaymentsAdmin = async (purchaseUpdates) => {
    const updated = await dataService.recordPurchasePayments(purchaseUpdates);
    setAdminPurchases(updated);
    showToast('Supplier payment recorded to Creditors Khata!');
  };

  const awardKarigarPointsAdmin = async (order, karigar, productsList = products, ordersList = adminOrders) => {
    const calc = calculateBillKarigarReward({
      order,
      products: productsList,
      returns: adminReturns,
      loyaltySettings,
    });
    const updatedPoints = await dataService.saveKarigarPointEntry({
      karigarId: karigar.id,
      karigarName: karigar.name,
      karigarPhone: karigar.phone || '-',
      trade: karigar.trade || 'Painter',
      orderId: order.id,
      orderDate: order.createdAt,
      billTotal: order.total,
      billProfit: calc.billProfit,
      rewardPctUsed: loyaltySettings.defaultProfitPct,
      pointsPerRupeeUsed: loyaltySettings.pointsPerRupee,
      pointsEarned: calc.points,
    });
    setKarigarPoints(updatedPoints);
    await syncApprovedKarigarPortals({
      karigarPoints: updatedPoints,
      products: productsList,
      orders: ordersList,
    });
    showToast(`Privately tagged ${karigar.name} (${calc.points} pts)`);
  };

  const saveKarigarAdmin = async (karigar) => {
    const { saved, karigars: updated } = await dataService.saveKarigar(karigar);
    setKarigars(updated);
    await syncApprovedKarigarPortals({ karigars: updated });
    showToast(`Saved ${saved.name} (${saved.trade})`);
    return saved;
  };

  const deleteKarigarAdmin = async (karigarId) => {
    const updated = await dataService.deleteKarigar(karigarId);
    setKarigars(updated);
    showToast('Karigar removed');
  };

  const deleteKarigarPointAdmin = async (entryId) => {
    const updated = await dataService.deleteKarigarPointEntry(entryId);
    setKarigarPoints(updated);
    await syncApprovedKarigarPortals({ karigarPoints: updated });
    showToast('Points entry deleted');
  };

  const redeemKarigarPointsAdmin = async ({ karigar, pointsRedeemed, payoutAmount, mode, note }) => {
    const updatedReds = await dataService.saveKarigarRedemption({
      karigarId: karigar.id,
      karigarName: karigar.name,
      pointsRedeemed,
      payoutAmount,
      mode,
      note,
    });
    setKarigarRedemptions(updatedReds);

    if ((mode === 'Cash' || mode === 'UPI / Bank') && Number(payoutAmount) > 0) {
      const updatedExp = await dataService.saveExpense({
        type: 'Expense',
        category: 'Karigar Loyalty Reward',
        mode,
        amount: Number(payoutAmount),
        note: `Karigar reward paid to ${karigar.name} (${pointsRedeemed} pts)${note ? ' — ' + note : ''}`,
      });
      setAdminExpenses(updatedExp);
    }

    await syncApprovedKarigarPortals({ karigarRedemptions: updatedReds });
    showToast(`Redeemed ${pointsRedeemed} pts for ${karigar.name}`);
    return updatedReds;
  };

  const deleteKarigarRedemptionAdmin = async (redemptionId) => {
    const updatedReds = await dataService.deleteKarigarRedemption(redemptionId);
    setKarigarRedemptions(updatedReds);
    await syncApprovedKarigarPortals({ karigarRedemptions: updatedReds });
    showToast('Redemption deleted & points restored');
  };

  const approveKarigarRegistrationAdmin = async (reg, linkTargetId = 'NEW') => {
    let nextKarigars = karigars;
    let linkedKarigarId = '';

    if (linkTargetId && linkTargetId !== 'NEW') {
      const existing = karigars.find((k) => k.id === linkTargetId);
      if (existing) {
        const res = await dataService.saveKarigar({
          ...existing,
          phone: existing.phone || reg.phone,
          approvedUid: reg.uid,
        });
        nextKarigars = res.karigars;
        linkedKarigarId = existing.id;
      }
    }

    if (!linkedKarigarId) {
      const res = await dataService.saveKarigar({
        name: reg.name,
        phone: reg.phone,
        trade: reg.trade || 'Painter',
        approvedUid: reg.uid,
        notes: reg.upiId ? `UPI: ${reg.upiId}` : '',
      });
      nextKarigars = res.karigars;
      linkedKarigarId = res.saved.id;
    }

    setKarigars(nextKarigars);
    const updatedRegs = await dataService.updateKarigarRegistration(reg.uid, {
      status: 'approved',
      karigarId: linkedKarigarId,
    });
    setKarigarRegistrations(updatedRegs);

    await syncApprovedKarigarPortals({ karigars: nextKarigars });
    showToast(`Approved ${reg.name} for Dewasi ID!`);
  };

  const rejectKarigarRegistrationAdmin = async (uid) => {
    const updatedRegs = await dataService.updateKarigarRegistration(uid, { status: 'rejected' });
    setKarigarRegistrations(updatedRegs);
    showToast('Registration rejected');
  };

  const handleKarigarRedeemRequestAdmin = async (req, nextStatus, mode = 'UPI / Bank') => {
    if (nextStatus === 'Paid') {
      const karigar =
        karigars.find((k) => k.id === req.karigarId) || {
          id: req.karigarId,
          name: req.karigarName,
          approvedUid: req.karigarUid,
        };
      await redeemKarigarPointsAdmin({
        karigar,
        pointsRedeemed: req.pointsRequested,
        payoutAmount: req.amountRupees,
        mode,
        note: `Dewasi ID payout ${req.id}${req.upiId ? ' (' + req.upiId + ')' : ''}`,
      });
    }
    const updatedReqs = await dataService.updateKarigarRedeemRequest(req.id, {
      status: nextStatus,
      paidMode: nextStatus === 'Paid' ? mode : '',
    });
    setKarigarRedeemRequests(updatedReqs);
    showToast(`Request ${req.id} marked as ${nextStatus}`);
  };

  const saveLoyaltySettingsAdmin = async (nextSettings) => {
    const saved = await dataService.saveLoyaltySettings(nextSettings);
    const merged = { ...DEFAULT_LOYALTY_SETTINGS, ...saved };
    setLoyaltySettings(merged);
    await syncApprovedKarigarPortals({ loyaltySettings: merged });
    showToast('Loyalty points settings saved!');
  };

  const createCounterBillAdmin = async (billPayload, deductStock = true, karigarId = '') => {
    const { newOrder, orders: updatedOrders, products: updatedProducts } =
      await dataService.createCounterBill(billPayload, deductStock);
    setAdminOrders(updatedOrders);
    setProducts(updatedProducts);
    const snaps = await dataService.saveTodayInventorySnapshot(updatedProducts);
    setInventorySnapshots(snaps);

    if (karigarId) {
      const karigar = karigars.find((k) => k.id === karigarId);
      if (karigar) {
        try {
          await awardKarigarPointsAdmin(newOrder, karigar, updatedProducts, updatedOrders);
        } catch (err) {
          console.error('Private karigar points save failed:', err);
        }
      }
    }

    showToast(`Counter bill ${newOrder.id} saved!`);
    return newOrder;
  };

  const deleteOrderAdmin = async (orderId) => {
    const updated = await dataService.deleteOrder(orderId);
    setAdminOrders(updated);
    await syncApprovedKarigarPortals({ orders: updated });
    showToast(`Order ${orderId} deleted`);
  };

  const createPurchaseAdmin = async (purchasePayload, addStock = true) => {
    const { newPurchase, purchases, products: updatedProducts } =
      await dataService.createPurchase(purchasePayload, addStock);
    setAdminPurchases(purchases);
    setProducts(updatedProducts);
    const snaps = await dataService.saveTodayInventorySnapshot(updatedProducts);
    setInventorySnapshots(snaps);
    showToast(`Purchase ${newPurchase.id} saved!`);
    return newPurchase;
  };

  const updatePurchasePaymentAdmin = async (purchaseId, paidAmount) => {
    const updated = await dataService.updatePurchasePayment(purchaseId, paidAmount);
    setAdminPurchases(updated);
    showToast('Supplier payment updated');
  };

  const deletePurchaseAdmin = async (purchaseId) => {
    const updated = await dataService.deletePurchase(purchaseId);
    setAdminPurchases(updated);
    showToast(`Purchase ${purchaseId} deleted`);
  };

  const createSalesReturnAdmin = async (returnPayload, restoreStock = true) => {
    const { newReturn, returns, orders: updatedOrders, products: updatedProducts } =
      await dataService.createSalesReturn(returnPayload, restoreStock);
    setAdminReturns(returns);
    setAdminOrders(updatedOrders);
    setProducts(updatedProducts);
    const snaps = await dataService.saveTodayInventorySnapshot(updatedProducts);
    setInventorySnapshots(snaps);
    await syncApprovedKarigarPortals({
      returns,
      orders: updatedOrders,
      products: updatedProducts,
    });
    showToast(`Sales Return ${newReturn.id} recorded!`);
    return newReturn;
  };

  const deleteReturnAdmin = async (returnId) => {
    const updated = await dataService.deleteReturn(returnId);
    setAdminReturns(updated);
    await syncApprovedKarigarPortals({ returns: updated });
    showToast(`Return ${returnId} deleted`);
  };

  const saveExpenseAdmin = async (entry) => {
    const updated = await dataService.saveExpense(entry);
    setAdminExpenses(updated);
    showToast('Cash Book entry saved');
  };

  const deleteExpenseAdmin = async (entryId) => {
    const updated = await dataService.deleteExpense(entryId);
    setAdminExpenses(updated);
    showToast('Cash Book entry deleted');
  };

  const resetCatalogAdmin = async () => {
    const fresh = await dataService.resetDemoCatalog();
    setProducts(fresh);
    showToast('Default catalog uploaded to cloud');
  };

  const value = {
    products,
    categoriesList,
    subCategoriesList,
    subSubCategoriesList,
    storefrontMedia,
    pricingRules,
    orders,
    adminOrders,
    adminPurchases,
    adminReturns,
    adminExpenses,
    inventorySnapshots,
    karigars,
    karigarPoints,
    karigarRedemptions,
    karigarRegistrations,
    karigarRedeemRequests,
    loyaltySettings,
    karigarMyRegistration,
    karigarMyPortal,
    karigarMyRequests,
    accountingSettings,
    aiSettings,
    adminUser,
    customerUser,
    authLoading,
    ownerPasswordSet,
    isOwnerUnlocked,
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
    selectedSubCategory,
    selectedSubSubCategory,
    searchQuery,
    cartOpen,
    lastOrder,
    setCartOpen,
    setSearchQuery,
    setSelectedCategory,
    setSelectedSubCategory,
    setSelectedSubSubCategory,
    navigate,
    loadInitialData,
    loadAdminOrders: loadAdminSuiteData,
    loadKarigarPortalData,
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
    submitKarigarRegistration,
    submitKarigarRedeemRequest,
    setupOrVerifyOwnerPassword,
    lockOwnerAccess,
    saveAccountingSettingsAdmin,
    saveAiSettingsAdmin,
    quickCreateProductsAdmin,
    saveStorefrontMediaAdmin,
    createPlumbingSubCategoriesAdmin,
    savePricingRulesAdmin,
    applySubCategoryDiscountsAdmin,
    bulkAddProductsAdmin,
    bulkSetCategoryGstAdmin,
    saveProductAdmin,
    deleteProductAdmin,
    updateOrderStatusAdmin,
    updateOrderDetailsAdmin,
    recordKhataPaymentsAdmin,
    recordSupplierPaymentsAdmin,
    awardKarigarPointsAdmin,
    saveKarigarAdmin,
    deleteKarigarAdmin,
    deleteKarigarPointAdmin,
    redeemKarigarPointsAdmin,
    deleteKarigarRedemptionAdmin,
    approveKarigarRegistrationAdmin,
    rejectKarigarRegistrationAdmin,
    handleKarigarRedeemRequestAdmin,
    saveLoyaltySettingsAdmin,
    createCounterBillAdmin,
    deleteOrderAdmin,
    createPurchaseAdmin,
    updatePurchasePaymentAdmin,
    deletePurchaseAdmin,
    createSalesReturnAdmin,
    deleteReturnAdmin,
    saveExpenseAdmin,
    deleteExpenseAdmin,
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