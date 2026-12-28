import React, { useMemo, useState } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  CATEGORIES,
  inferPaintSubCategory,
} from '../data/demoData';
import { formatINR, useStore } from '../context/StoreContext';
import { downloadBillPdf, shareBillPdf } from '../services/billPdf';
import { aiService } from '../services/aiService';
import BillModal from '../components/BillModal';
import CounterBillModal from '../components/CounterBillModal';
import KhataTab from '../components/KhataTab';
import CashBookTab from '../components/CashBookTab';
import ReportsTab from '../components/ReportsTab';
import KarigarLoyaltyTab from '../components/KarigarLoyaltyTab';
import QrGeneratorModal from '../components/QrGeneratorModal';
import OwnerLockModal from '../components/OwnerLockModal';
import PaintCalculatorModal from '../components/PaintCalculatorModal';
import CategoryMediaModal from '../components/CategoryMediaModal';
import PlumbingPricingModal, {
  calcPriceFromList,
  getRuleKey,
} from '../components/PlumbingPricingModal';
import AiSettingsModal from '../components/AiSettingsModal';
import VoiceInputButton from '../components/VoiceInputButton';

const EMPTY_FORM = {
  id: '',
  sku: '',
  name: '',
  category: CATEGORIES[0].name,
  subCategory: 'Interior',
  subSubCategory: '',
  unit: '',
  listPrice: '',
  purchaseDiscPct: '',
  sellingDiscPct: '',
  price: '',
  purchasePrice: '',
  gstRate: '',
  mrp: '',
  stock: '',
  badge: '',
  imageUrl: '',
  featured: false,
  bestseller: false,
  description: '',
  variants: [],
};

function getProductStockMetrics(p) {
  const variants = Array.isArray(p.variants)
    ? p.variants.filter((v) => v && v.unit)
    : [];
  if (variants.length > 0) {
    const totalUnits = variants.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
      0
    );
    const totalCostVal = variants.reduce(
      (sum, v) =>
        sum +
        Math.max(0, Number(v.stock) || 0) *
          Number(v.purchasePrice || p.purchasePrice || 0),
      0
    );
    const totalSaleVal = variants.reduce(
      (sum, v) =>
        sum + Math.max(0, Number(v.stock) || 0) * Number(v.price || p.price || 0),
      0
    );
    const hasLow = variants.some((v) => Number(v.stock) > 0 && Number(v.stock) <= 10);
    const hasOut = variants.some((v) => Number(v.stock) <= 0);
    return {
      hasVariants: true,
      variants,
      totalUnits,
      totalCostVal,
      totalSaleVal,
      hasLow,
      hasOut,
    };
  }
  const qty = Math.max(0, Number(p.stock) || 0);
  return {
    hasVariants: false,
    variants: [],
    totalUnits: qty,
    totalCostVal: qty * (Number(p.purchasePrice) || 0),
    totalSaleVal: qty * (Number(p.price) || 0),
    hasLow: qty > 0 && qty <= 10,
    hasOut: qty <= 0,
  };
}

function compressImageToDataUrl(file, maxSize = 480, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const result = canvas.toDataURL('image/jpeg', quality);
        if (result.length > 700000) {
          reject(new Error('Image is still too large. Please pick a smaller image.'));
          return;
        }
        resolve(result);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function csvCell(value = '') {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminDashboard() {
  const {
    products,
    categoriesList,
    subCategoriesList,
    subSubCategoriesList,
    pricingRules,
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
    accountingSettings,
    aiSettings,
    adminUser,
    authLoading,
    ownerPasswordSet,
    isOwnerUnlocked,
    loadAdminOrders,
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
    navigate,
    showToast,
  } = useStore();

  const [email, setEmail] = useState('dewasimart@gmail.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState('orders');

  const [prodSearch, setProdSearch] = useState('');
  const [prodCategory, setProdCategory] = useState('All');
  const [prodSort, setProdSort] = useState('name-asc');
  const [stockFilter, setStockFilter] = useState('all');
  const [customStockInputs, setCustomStockInputs] = useState({});

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [activeBillOrderId, setActiveBillOrderId] = useState(null);
  const [showCounterBill, setShowCounterBill] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);
  const [showPaintCalc, setShowPaintCalc] = useState(false);
  const [showPlumbingPricing, setShowPlumbingPricing] = useState(false);
  const [showCatMedia, setShowCatMedia] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [voiceProductBusy, setVoiceProductBusy] = useState(false);

  const [pendingLockedAction, setPendingLockedAction] = useState(null);

  const [editingForm, setEditingForm] = useState(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeBillOrder = useMemo(
    () => adminOrders.find((o) => o.id === activeBillOrderId) || null,
    [adminOrders, activeBillOrderId]
  );

  const pendingKarigarAlerts = useMemo(
    () =>
      karigarRegistrations.filter((r) => r.status === 'pending').length +
      karigarRedeemRequests.filter((r) => r.status === 'Pending').length,
    [karigarRegistrations, karigarRedeemRequests]
  );

  const requireOwnerAuth = (label, callback) => {
    if (isOwnerUnlocked) {
      callback();
      return;
    }
    setPendingLockedAction({ label, callback });
  };

  const metrics = useMemo(() => {
    let lowStock = 0;
    let outOfStock = 0;
    let totalStockCostValue = 0;
    products.forEach((p) => {
      const m = getProductStockMetrics(p);
      if (m.hasLow) lowStock += 1;
      if (m.hasOut) outOfStock += 1;
      totalStockCostValue += m.totalCostVal;
    });

    const pendingOrders = adminOrders.filter(
      (o) => o.status === 'Pending Confirmation' || o.status === 'WhatsApp Pending'
    ).length;
    const activeOrders = adminOrders.filter((o) => o.status !== 'Cancelled');
    const activeRevenue = activeOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const todayStr = new Date().toLocaleDateString('en-IN');
    const todayOrders = activeOrders.filter(
      (o) => new Date(o.createdAt).toLocaleDateString('en-IN') === todayStr
    );
    const todayRevenue = todayOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    const totalUdhaar = activeOrders.reduce((sum, o) => {
      const hasPaidField =
        o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
      const isKhataBill =
        hasPaidField ||
        o.paymentMethod === 'Udhaar / Credit' ||
        o.paymentMethod === 'Payment Pending' ||
        o.source === 'Shop Counter' ||
        Number(o.returnCreditApplied || 0) > 0 ||
        (o.paymentHistory && o.paymentHistory.length > 0);
      if (!isKhataBill) return sum;
      const paidVal = hasPaidField ? Math.max(0, Number(o.paidAmount) || 0) : 0;
      const raw = Math.max(0, Number(o.total) - paidVal - Number(o.returnCreditApplied || 0));
      return sum + (raw < 0.5 ? 0 : Math.round(raw));
    }, 0);

    return {
      totalProducts: products.length,
      lowStock,
      outOfStock,
      pendingOrders,
      totalOrders: adminOrders.length,
      activeRevenue,
      todayRevenue,
      todayCount: todayOrders.length,
      totalUdhaar,
      totalStockCostValue,
    };
  }, [products, adminOrders]);

  const reorderRows = useMemo(() => {
    const rows = [];
    products.forEach((p) => {
      const variants = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.unit)
        : [];
      if (variants.length > 0) {
        variants.forEach((v) => {
          const stk = Number(v.stock) || 0;
          if (stk <= 10) {
            rows.push({
              name: p.name,
              unit: v.unit,
              category: p.category,
              stock: stk,
              cost: Number(v.purchasePrice || p.purchasePrice || 0),
            });
          }
        });
      } else {
        const stk = Number(p.stock) || 0;
        if (stk <= 10) {
          rows.push({
            name: p.name,
            unit: p.unit,
            category: p.category,
            stock: stk,
            cost: Number(p.purchasePrice || 0),
          });
        }
      }
    });
    return rows.sort((a, b) => a.stock - b.stock);
  }, [products]);

  const categoryCounts = useMemo(() => {
    const map = {};
    categoriesList.forEach((c) => {
      map[c.name] = 0;
    });
    products.forEach((p) => {
      map[p.category] = (map[p.category] || 0) + 1;
    });
    return map;
  }, [products, categoriesList]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    let list = products.filter((p) => {
      const catMatch = prodCategory === 'All' || p.category === prodCategory;
      const variantMatch =
        Array.isArray(p.variants) &&
        p.variants.some((v) => (v.unit || '').toLowerCase().includes(q));
      const queryMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.unit || '').toLowerCase().includes(q) ||
        (p.subSubCategory || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        variantMatch;
      const m = getProductStockMetrics(p);
      const stockMatch =
        activeTab !== 'inventory' ||
        stockFilter === 'all' ||
        (stockFilter === 'low' && m.hasLow) ||
        (stockFilter === 'out' && m.hasOut);
      return catMatch && queryMatch && stockMatch;
    });

    if (prodSort === 'name-asc') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (prodSort === 'stock-asc') {
      list = [...list].sort(
        (a, b) => getProductStockMetrics(a).totalUnits - getProductStockMetrics(b).totalUnits
      );
    } else if (prodSort === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (prodSort === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, prodSearch, prodCategory, prodSort, stockFilter, activeTab]);

  const stockValuationShown = useMemo(() => {
    return filteredProducts.reduce(
      (acc, p) => {
        const m = getProductStockMetrics(p);
        acc.atSale += m.totalSaleVal;
        acc.atCost += m.totalCostVal;
        return acc;
      },
      { atSale: 0, atCost: 0 }
    );
  }, [filteredProducts]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return adminOrders.filter((o) => {
      const hasPaidField =
        o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
      const isKhata =
        hasPaidField ||
        o.paymentMethod === 'Udhaar / Credit' ||
        o.paymentMethod === 'Payment Pending' ||
        o.source === 'Shop Counter' ||
        Number(o.returnCreditApplied || 0) > 0;
      const paidVal = hasPaidField ? Math.max(0, Number(o.paidAmount) || 0) : 0;
      const rawDue = isKhata
        ? Math.max(0, Number(o.total) - paidVal - Number(o.returnCreditApplied || 0))
        : 0;
      const balanceDue = rawDue < 0.5 ? 0 : Math.round(rawDue);
      const statusMatch =
        orderStatusFilter === 'All' ||
        (orderStatusFilter === 'UDHAAR'
          ? balanceDue > 0 && o.status !== 'Cancelled'
          : o.status === orderStatusFilter);
      const queryMatch =
        !q ||
        (o.id || '').toLowerCase().includes(q) ||
        (o.customer?.name || '').toLowerCase().includes(q) ||
        (o.customer?.phone || '').toLowerCase().includes(q) ||
        (o.customer?.village || '').toLowerCase().includes(q) ||
        (o.customer?.address || '').toLowerCase().includes(q);
      return statusMatch && queryMatch;
    });
  }, [adminOrders, orderSearch, orderStatusFilter]);

  const possibleDuplicates = useMemo(() => {
    if (!editingForm || !isNewProduct) return [];
    const nameQ = editingForm.name.trim().toLowerCase();
    const skuQ = editingForm.sku.trim().toLowerCase();
    if (nameQ.length < 3 && skuQ.length < 3) return [];

    const words = nameQ.split(/\s+/).filter((w) => w.length >= 3);
    return products
      .filter((p) => {
        if (skuQ && (p.sku || '').toLowerCase() === skuQ) return true;
        const pName = p.name.toLowerCase();
        if (nameQ.length >= 3 && pName.includes(nameQ)) return true;
        if (words.length >= 2 && words.every((w) => pName.includes(w))) return true;
        return false;
      })
      .slice(0, 4);
  }, [editingForm, isNewProduct, products]);

  const editingCategorySubs = useMemo(() => {
    if (!editingForm) return [];
    return subCategoriesList.filter((s) => s.parentCategory === editingForm.category);
  }, [editingForm, subCategoriesList]);

  const editingSubSubs = useMemo(() => {
    if (!editingForm) return [];
    const list = subSubCategoriesList
      .filter(
        (ss) =>
          ss.parentCategory === editingForm.category &&
          ((ss.parentSubCategory || 'All') === 'All' ||
            ss.parentSubCategory === editingForm.subCategory)
      )
      .map((ss) => ss.name);
    return Array.from(new Set(list));
  }, [editingForm, subSubCategoriesList]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!email.trim() || !password) {
      setAuthError('Please enter your admin email and password.');
      return;
    }

    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword('');
    } catch (err) {
      console.error('Admin login error:', err);
      setAuthError('Invalid email or password. Make sure Email/Password login is enabled in Firebase.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate('home');
  };

  const handleOpenNew = () => {
    setFormError('');
    setIsNewProduct(true);
    const defaultCat = categoriesList[0]?.name || CATEGORIES[0].name;
    const defaultSubs = subCategoriesList.filter((s) => s.parentCategory === defaultCat);
    const defaultSub = defaultSubs[0]?.name || '';
    const rule = pricingRules?.[getRuleKey(defaultCat, defaultSub)];
    setEditingForm({
      ...EMPTY_FORM,
      id: `dm-${Date.now()}`,
      sku: `DM-${Math.floor(100 + Math.random() * 900)}`,
      category: defaultCat,
      subCategory: defaultSub,
      subSubCategory: '',
      purchaseDiscPct: rule ? String(rule.purchaseDiscPct || '') : '',
      sellingDiscPct: rule ? String(rule.sellingDiscPct || '') : '',
      variants: [],
    });
  };

  const handleCloneProduct = (product) => {
    setFormError('');
    setIsNewProduct(true);
    const catSubs = subCategoriesList.filter((s) => s.parentCategory === product.category);
    const fallbackSub =
      product.category === 'Paints'
        ? inferPaintSubCategory(product)
        : catSubs[0]?.name || '';
    const resolvedSub = product.subCategory || fallbackSub;

    setEditingForm({
      ...EMPTY_FORM,
      ...product,
      id: `dm-${Date.now()}`,
      sku: `DM-${Math.floor(100 + Math.random() * 900)}`,
      name: `${product.name} (Copy)`,
      subCategory: resolvedSub,
      subSubCategory: product.subSubCategory || '',
      imageUrl: product.imageUrl || '',
      listPrice: product.listPrice ? String(product.listPrice) : '',
      purchaseDiscPct:
        product.purchaseDiscPct !== undefined && product.purchaseDiscPct !== null
          ? String(product.purchaseDiscPct)
          : '',
      sellingDiscPct:
        product.sellingDiscPct !== undefined && product.sellingDiscPct !== null
          ? String(product.sellingDiscPct)
          : '',
      price: String(product.price),
      purchasePrice: product.purchasePrice ? String(product.purchasePrice) : '',
      gstRate:
        product.gstRate !== undefined && product.gstRate !== null
          ? String(product.gstRate)
          : '',
      mrp: String(product.mrp),
      stock: '0',
      variants: Array.isArray(product.variants)
        ? product.variants.map((v, idx) => ({
            id: `var-${Date.now()}-${idx}`,
            unit: v.unit || '',
            listPrice: v.listPrice ? String(v.listPrice) : '',
            purchasePrice: v.purchasePrice ? String(v.purchasePrice) : '',
            price: v.price ? String(v.price) : '',
            mrp: v.mrp ? String(v.mrp) : '',
            stock: '0',
          }))
        : [],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Cloned "${product.name}" — change Name & Stock and click Save!`);
  };

  const handleVoiceFillProduct = async ({ audioBlob, textPrompt }) => {
    if (!aiSettings?.geminiApiKey) {
      showToast('Add your Gemini API Key in AI Settings first.');
      setShowAiSettings(true);
      return;
    }
    setVoiceProductBusy(true);
    setFormError('');
    try {
      const res = await aiService.parseVoiceNewProduct({
        apiKey: aiSettings.geminiApiKey,
        audioBlob,
        textPrompt,
        categoriesList,
        subCategoriesList,
      });

      if (!editingForm) {
        setIsNewProduct(true);
      }

      setEditingForm((prev) => {
        const defaultCat = categoriesList[0]?.name || CATEGORIES[0].name;
        const base = prev || {
          ...EMPTY_FORM,
          id: `dm-${Date.now()}`,
          sku: `DM-${Math.floor(100 + Math.random() * 900)}`,
          category: defaultCat,
          subCategory: '',
          subSubCategory: '',
          variants: [],
        };
        const matchedCat =
          categoriesList.find(
            (c) => c.name.toLowerCase() === String(res.category || '').toLowerCase()
          )?.name || base.category;
        const catSubs = subCategoriesList.filter((s) => s.parentCategory === matchedCat);
        const matchedSub =
          catSubs.find(
            (s) => s.name.toLowerCase() === String(res.subCategory || '').toLowerCase()
          )?.name ||
          (catSubs[0]?.name || '');

        return {
          ...base,
          name: res.name || base.name,
          category: matchedCat,
          subCategory: matchedSub,
          unit: res.unit || base.unit,
          purchasePrice:
            Number(res.purchasePrice) > 0 ? String(res.purchasePrice) : base.purchasePrice,
          price: Number(res.price) > 0 ? String(res.price) : base.price,
          mrp: Number(res.mrp) > 0 ? String(res.mrp) : base.mrp,
          stock:
            res.stock !== undefined && res.stock !== null && Number(res.stock) >= 0
              ? String(res.stock)
              : base.stock,
          gstRate:
            res.gstRate !== null && res.gstRate !== undefined
              ? String(res.gstRate)
              : base.gstRate,
          description: res.description || base.description,
        };
      });

      showToast(
        `AI filled product${res.transcript ? ` from: "${res.transcript}"` : '!'}`
      );
    } catch (err) {
      setFormError(err.message || 'Could not understand product details.');
      showToast(err.message || 'Voice product fill failed.');
    } finally {
      setVoiceProductBusy(false);
    }
  };

  const handleOpenEdit = (product) => {
    setFormError('');
    setIsNewProduct(false);
    const catSubs = subCategoriesList.filter((s) => s.parentCategory === product.category);
    const fallbackSub =
      product.category === 'Paints'
        ? inferPaintSubCategory(product)
        : catSubs[0]?.name || '';
    const resolvedSub = product.subCategory || fallbackSub;
    const resolvedSubSub = product.subSubCategory || '';
    const rule =
      (resolvedSubSub &&
        pricingRules?.[getRuleKey(product.category, resolvedSub, resolvedSubSub)]) ||
      pricingRules?.[getRuleKey(product.category, resolvedSub)];

    setEditingForm({
      ...EMPTY_FORM,
      ...product,
      subCategory: resolvedSub,
      subSubCategory: resolvedSubSub,
      imageUrl: product.imageUrl || '',
      listPrice: product.listPrice ? String(product.listPrice) : '',
      purchaseDiscPct:
        product.purchaseDiscPct !== undefined && product.purchaseDiscPct !== null
          ? String(product.purchaseDiscPct)
          : rule
          ? String(rule.purchaseDiscPct || '')
          : '',
      sellingDiscPct:
        product.sellingDiscPct !== undefined && product.sellingDiscPct !== null
          ? String(product.sellingDiscPct)
          : rule
          ? String(rule.sellingDiscPct || '')
          : '',
      price: String(product.price),
      purchasePrice: product.purchasePrice ? String(product.purchasePrice) : '',
      gstRate:
        product.gstRate !== undefined && product.gstRate !== null
          ? String(product.gstRate)
          : '',
      mrp: String(product.mrp),
      stock: String(product.stock),
      variants: Array.isArray(product.variants)
        ? product.variants.map((v) => ({
            id: v.id || `var-${Date.now()}-${Math.random()}`,
            brand: v.brand || '',
            unit: v.unit || '',
            listPrice: v.listPrice ? String(v.listPrice) : '',
            purchasePrice: v.purchasePrice ? String(v.purchasePrice) : '',
            price: v.price ? String(v.price) : '',
            mrp: v.mrp ? String(v.mrp) : '',
            stock: v.stock !== undefined ? String(v.stock) : '0',
          }))
        : [],
    });
  };

  const applyListPricingToForm = (nextForm) => {
    const rule =
      (nextForm.subSubCategory &&
        pricingRules?.[
          getRuleKey(nextForm.category, nextForm.subCategory, nextForm.subSubCategory)
        ]) ||
      pricingRules?.[getRuleKey(nextForm.category, nextForm.subCategory)];
    const isBasic = Boolean(rule?.isBasicPlusGst);
    const gstPct = Number(rule?.gstPct || 18);

    const updated = { ...nextForm };
    const listVal = Number(nextForm.listPrice);
    if (listVal > 0) {
      updated.mrp = String(
        isBasic ? Math.round(listVal * (1 + gstPct / 100)) : Math.round(listVal)
      );
      if (nextForm.purchaseDiscPct !== '') {
        updated.purchasePrice = String(
          calcPriceFromList({
            listPrice: listVal,
            discPct: nextForm.purchaseDiscPct,
            isBasicPlusGst: isBasic,
            gstPct,
          })
        );
      }
      if (nextForm.sellingDiscPct !== '') {
        updated.price = String(
          calcPriceFromList({
            listPrice: listVal,
            discPct: nextForm.sellingDiscPct,
            isBasicPlusGst: isBasic,
            gstPct,
          })
        );
      }
    }

    if (Array.isArray(nextForm.variants) && nextForm.variants.length > 0) {
      updated.variants = nextForm.variants.map((v) => {
        const vList = Number(v.listPrice);
        if (vList <= 0) return v;
        return {
          ...v,
          mrp: String(isBasic ? Math.round(vList * (1 + gstPct / 100)) : Math.round(vList)),
          ...(nextForm.purchaseDiscPct !== ''
            ? {
                purchasePrice: String(
                  calcPriceFromList({
                    listPrice: vList,
                    discPct: nextForm.purchaseDiscPct,
                    isBasicPlusGst: isBasic,
                    gstPct,
                  })
                ),
              }
            : {}),
          ...(nextForm.sellingDiscPct !== ''
            ? {
                price: String(
                  calcPriceFromList({
                    listPrice: vList,
                    discPct: nextForm.sellingDiscPct,
                    isBasicPlusGst: isBasic,
                    gstPct,
                  })
                ),
              }
            : {}),
        };
      });
    }
    return updated;
  };

  const handleAddVariantRow = (unitLabel = '') => {
    setEditingForm((prev) => ({
      ...prev,
      variants: [
        ...(prev.variants || []),
        {
          id: `var-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          unit: unitLabel,
          listPrice: '',
          purchasePrice: '',
          price: '',
          mrp: '',
          stock: prev.stock || '0',
        },
      ],
    }));
  };

  const handleApplyPaintPackPreset = () => {
    setEditingForm((prev) => {
      const existing = prev.variants || [];
      const existingUnits = new Set(existing.map((v) => v.unit.trim().toLowerCase()));
      const additions = ['20 Ltr', '10 Ltr', '4 Ltr', '1 Ltr']
        .filter((u) => !existingUnits.has(u.toLowerCase()))
        .map((u, idx) => ({
          id: `var-${Date.now()}-${idx}`,
          unit: u,
          listPrice: '',
          purchasePrice: '',
          price: '',
          mrp: '',
          stock: prev.stock || '0',
        }));
      return { ...prev, variants: [...existing, ...additions] };
    });
  };

  const handleApplyPlumbingSizePreset = () => {
    setEditingForm((prev) => {
      const existing = prev.variants || [];
      const existingUnits = new Set(existing.map((v) => v.unit.trim().toLowerCase()));
      const additions = ['1/2"', '3/4"', '1"', '1 1/4"', '1 1/2"', '2"']
        .filter((u) => !existingUnits.has(u.toLowerCase()))
        .map((u, idx) => ({
          id: `var-${Date.now()}-${idx}`,
          unit: u,
          listPrice: '',
          purchasePrice: '',
          price: '',
          mrp: '',
          stock: prev.stock || '0',
        }));
      return { ...prev, variants: [...existing, ...additions] };
    });
  };

  const handleUpdateVariantRow = (idx, field, val) => {
    setEditingForm((prev) => {
      const rule =
        (prev.subSubCategory &&
          pricingRules?.[
            getRuleKey(prev.category, prev.subCategory, prev.subSubCategory)
          ]) ||
        pricingRules?.[getRuleKey(prev.category, prev.subCategory)];
      const isBasic = Boolean(rule?.isBasicPlusGst);
      const gstPct = Number(rule?.gstPct || 18);

      return {
        ...prev,
        variants: (prev.variants || []).map((v, i) => {
          if (i !== idx) return v;
          const nextRow = { ...v, [field]: val };
          if (field === 'listPrice') {
            const vList = Number(val);
            if (vList > 0) {
              nextRow.mrp = String(
                isBasic ? Math.round(vList * (1 + gstPct / 100)) : Math.round(vList)
              );
              if (prev.purchaseDiscPct !== '') {
                nextRow.purchasePrice = String(
                  calcPriceFromList({
                    listPrice: vList,
                    discPct: prev.purchaseDiscPct,
                    isBasicPlusGst: isBasic,
                    gstPct,
                  })
                );
              }
              if (prev.sellingDiscPct !== '') {
                nextRow.price = String(
                  calcPriceFromList({
                    listPrice: vList,
                    discPct: prev.sellingDiscPct,
                    isBasicPlusGst: isBasic,
                    gstPct,
                  })
                );
              }
            }
          }
          return nextRow;
        }),
      };
    });
  };

  const handleRemoveVariantRow = (idx) => {
    setEditingForm((prev) => ({
      ...prev,
      variants: (prev.variants || []).filter((_, i) => i !== idx),
    }));
  };

  const handleCleanDuplicateVariants = () => {
    setEditingForm((prev) => {
      const seen = new Set();
      const cleaned = [];
      (prev.variants || []).forEach((v) => {
        if (v.brand && String(v.brand).trim()) {
          return;
        }
        const key = String(v.unit || '').trim().toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key);
        cleaned.push({ ...v, brand: '' });
      });
      return { ...prev, variants: cleaned };
    });
    showToast('Removed extra/branded duplicate sizes! Click Save Product to confirm.');
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }

    setUploadingImg(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setEditingForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err) {
      setFormError(err.message || 'Could not process image.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFormError('');

    const rawVariants = (editingForm.variants || []).filter(
      (v) => v.unit.trim() || Number(v.price) > 0 || Number(v.listPrice) > 0
    );
    const cleanVariants = [];
    for (const v of rawVariants) {
      const vPrice = Number(v.price);
      if (!v.unit.trim() || Number.isNaN(vPrice) || vPrice <= 0) {
        setFormError('Every Pack/Size Option must have a Size Name (e.g. 1/2" or 20 Ltr) and Selling Price > 0.');
        return;
      }
      const vMrp = Number(v.mrp) || vPrice;
      const vCost = Math.max(0, Number(v.purchasePrice) || 0);
      const vStock = Math.max(0, Number(v.stock) || 0);
      cleanVariants.push({
        id: v.id || `var-${Date.now()}-${cleanVariants.length}`,
        unit: v.unit.trim(),
        listPrice: v.listPrice ? Number(v.listPrice) : null,
        price: vPrice,
        mrp: Math.max(vPrice, vMrp),
        purchasePrice: vCost,
        stock: vStock,
      });
    }

    const lowestVariant =
      cleanVariants.length > 0
        ? [...cleanVariants].sort((a, b) => a.price - b.price)[0]
        : null;
    const totalVariantStock = cleanVariants.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
      0
    );

    const resolvedUnit = editingForm.unit.trim() || lowestVariant?.unit || '';
    const priceNum = Number(editingForm.price) || lowestVariant?.price || 0;
    const purchaseNum =
      Math.max(0, Number(editingForm.purchasePrice) || 0) ||
      lowestVariant?.purchasePrice ||
      0;
    const mrpNum = Number(editingForm.mrp) || lowestVariant?.mrp || priceNum;
    const stockNum =
      cleanVariants.length > 0
        ? totalVariantStock
        : Number(editingForm.stock || 0);

    if (!editingForm.name.trim() || !resolvedUnit) {
      setFormError('Product name and unit/pack size (or Size Options) are required.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum <= 0) {
      setFormError('Enter a valid positive selling price.');
      return;
    }
    if (Number.isNaN(stockNum) || stockNum < 0) {
      setFormError('Stock quantity cannot be negative.');
      return;
    }

    const catSubs = subCategoriesList.filter((s) => s.parentCategory === editingForm.category);
    const resolvedSub =
      catSubs.length > 0
        ? editingForm.subCategory ||
          (editingForm.category === 'Paints'
            ? inferPaintSubCategory(editingForm)
            : catSubs[0].name)
        : '';

    setSaving(true);
    try {
      await saveProductAdmin({
        ...editingForm,
        name: editingForm.name.trim(),
        unit: resolvedUnit,
        subCategory: resolvedSub,
        subSubCategory: (editingForm.subSubCategory || '').trim(),
        imageUrl: editingForm.imageUrl.trim(),
        listPrice: editingForm.listPrice
          ? Number(editingForm.listPrice)
          : lowestVariant?.listPrice || null,
        purchaseDiscPct:
          editingForm.purchaseDiscPct !== '' ? Number(editingForm.purchaseDiscPct) : null,
        sellingDiscPct:
          editingForm.sellingDiscPct !== '' ? Number(editingForm.sellingDiscPct) : null,
        price: priceNum,
        purchasePrice: purchaseNum,
        gstRate: editingForm.gstRate === '' ? null : Number(editingForm.gstRate),
        mrp: Math.max(priceNum, mrpNum),
        stock: stockNum,
        variants: cleanVariants,
        description: editingForm.description.trim() || 'Retail supply item at Dewasi Mart.',
        specs: editingForm.specs || {},
      });
      setEditingForm(null);
      setIsNewProduct(false);
    } catch (err) {
      console.error('Save product error:', err);
      setFormError(err.message || 'Could not save product to Firebase. Check Firestore Rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = (product) => {
    requireOwnerAuth('Delete Product', () => {
      if (window.confirm(`Delete "${product.name}" from your live store?`)) {
        deleteProductAdmin(product.id);
      }
    });
  };

  const handleResetCatalog = () => {
    requireOwnerAuth('Restore Default Starter Items', () => {
      if (
        window.confirm(
          'Are you sure? This will reset starter items back to their default prices and stock (your custom added items stay).'
        )
      ) {
        resetCatalogAdmin();
      }
    });
  };

  const handleQuickStockChange = async (product, delta) => {
    const nextStock = Math.max(0, Number(product.stock) + delta);
    await saveProductAdmin({ ...product, stock: nextStock });
  };

  const handleSetCustomStock = async (product) => {
    const raw = customStockInputs[product.id];
    if (raw === undefined || raw === '') return;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0) {
      showToast('Enter a valid stock number (0 or more).');
      return;
    }
    await saveProductAdmin({ ...product, stock: Math.floor(num) });
    setCustomStockInputs((prev) => ({ ...prev, [product.id]: '' }));
  };

  const handleQuickVariantStockChange = async (product, variantId, delta) => {
    const updatedVariants = (product.variants || []).map((v) =>
      v.id === variantId
        ? { ...v, stock: Math.max(0, (Number(v.stock) || 0) + delta) }
        : v
    );
    const nextTotal = updatedVariants.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
      0
    );
    await saveProductAdmin({ ...product, variants: updatedVariants, stock: nextTotal });
  };

  const handleSetCustomVariantStock = async (product, variantId) => {
    const inputKey = `${product.id}__${variantId}`;
    const raw = customStockInputs[inputKey];
    if (raw === undefined || raw === '') return;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0) {
      showToast('Enter a valid stock number (0 or more).');
      return;
    }
    const updatedVariants = (product.variants || []).map((v) =>
      v.id === variantId ? { ...v, stock: Math.floor(num) } : v
    );
    const nextTotal = updatedVariants.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
      0
    );
    await saveProductAdmin({ ...product, variants: updatedVariants, stock: nextTotal });
    setCustomStockInputs((prev) => ({ ...prev, [inputKey]: '' }));
  };

  const handleCopyReorderList = async () => {
    if (reorderRows.length === 0) {
      showToast('All items have healthy stock (>10 units)!');
      return;
    }
    const lines = [
      `*DEWASI MART - STOCK REORDER LIST (${new Date().toLocaleDateString('en-IN')})*`,
      ``,
      ...reorderRows.map(
        (r, i) =>
          `${i + 1}. ${r.name} (${r.unit}) — Left: ${r.stock === 0 ? 'OUT OF STOCK' : r.stock}`
      ),
    ];
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${reorderRows.length} low/out items — paste in WhatsApp to your supplier!`);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleExportReorderCsv = () => {
    if (reorderRows.length === 0) {
      showToast('No low/out-of-stock items right now.');
      return;
    }
    downloadCsv(
      'dewasi-mart-reorder-list.csv',
      ['Item Name', 'Size / Pack', 'Category', 'Current Stock', 'Last Cost (INR)'],
      reorderRows.map((r) => [r.name, r.unit, r.category, r.stock, r.cost])
    );
    showToast(`Downloaded Reorder CSV (${reorderRows.length} items)`);
  };

  const handleDeleteOrder = (order) => {
    requireOwnerAuth('Delete Bill / Order', () => {
      if (
        window.confirm(
          `Delete bill ${order.id} (${order.customer?.name}, ${formatINR(order.total)})? This cannot be undone.`
        )
      ) {
        deleteOrderAdmin(order.id);
      }
    });
  };

  const handleCreateCounterBill = async (
    billPayload,
    deductStock,
    openPdfAfter = true,
    karigarId = ''
  ) => {
    const created = await createCounterBillAdmin(billPayload, deductStock, karigarId);
    setShowCounterBill(false);
    setActiveTab('orders');
    if (openPdfAfter) {
      setActiveBillOrderId(created.id);
    }
  };

  const handleSaveCalcCostToProduct = async (product, roundedCost) => {
    await saveProductAdmin({ ...product, purchasePrice: roundedCost });
    showToast(`Saved ₹${roundedCost} as purchase cost for ${product.name}`);
  };

  const handleExportProductsCsv = () => {
    downloadCsv(
      'dewasi-mart-products.csv',
      ['SKU', 'Name', 'Category', 'Sub-Category', 'Sub-Sub-Category', 'Unit', 'List Price', 'Buy Disc %', 'Purchase Price (INR)', 'Sell Disc %', 'Selling Price (INR)', 'MRP (INR)', 'Stock'],
      filteredProducts.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.subCategory || (p.category === 'Paints' ? inferPaintSubCategory(p) : ''),
        p.subSubCategory || '',
        p.unit,
        p.listPrice || p.mrp || '',
        p.purchaseDiscPct ?? '',
        p.purchasePrice || 0,
        p.sellingDiscPct ?? '',
        p.price,
        p.mrp,
        getProductStockMetrics(p).totalUnits,
      ])
    );
    showToast('Downloaded products CSV');
  };

  const handleExportOrdersCsv = () => {
    downloadCsv(
      'dewasi-mart-orders.csv',
      [
        'Bill/Order ID',
        'Date',
        'Customer Name',
        'Phone',
        'Village',
        'PIN',
        'Items',
        'Discount (INR)',
        'Total (INR)',
        'Cash Paid (INR)',
        'UPI Paid (INR)',
        'Total Paid (INR)',
        'Mode',
        'Status',
      ],
      filteredOrders.map((o) => [
        o.id,
        new Date(o.createdAt).toLocaleString('en-IN'),
        o.customer?.name,
        o.customer?.phone,
        o.customer?.village,
        o.customer?.pincode,
        (o.items || []).map((i) => `${i.name} x${i.quantity}`).join(' | '),
        o.discount || 0,
        o.total,
        o.cashPaid ?? '',
        o.upiPaid ?? '',
        o.paidAmount ?? '',
        o.paymentMethod,
        o.status,
      ])
    );
    showToast('Downloaded orders CSV');
  };

  if (authLoading) {
    return (
      <div className="admin-shell" style={{ display: 'grid', placeItems: 'center', padding: '24px' }}>
        <p style={{ color: 'var(--text-muted)' }}>Checking admin session...</p>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="admin-shell" style={{ display: 'grid', placeItems: 'center', padding: '24px' }}>
        <div className="card-box" style={{ width: '100%', maxWidth: '420px' }}>
          <h1 style={{ fontSize: '1.35rem', marginBottom: '6px' }}>
            DEWASI MART &mdash; Cloud Admin Login
          </h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '18px' }}>
            Sign in with your Firebase admin email and password to manage live products and orders.
          </p>

          {authError && (
            <div className="alert alert-error" style={{ marginBottom: '14px' }}>
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="form-field">
              <label htmlFor="admin-email">Admin Email</label>
              <input
                id="admin-email"
                type="email"
                className="input-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="admin-pass">Password</label>
              <input
                id="admin-pass"
                type="password"
                className="input-control"
                placeholder="Enter your Firebase admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={signingIn}>
              {signingIn ? 'Signing in...' : 'Sign In to Admin Dashboard'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              onClick={() => navigate('home')}
            >
              Return to Public Storefront
            </button>
          </form>
        </div>
      </div>
    );
  }

  const TAB_TITLES = {
    orders: { title: 'Orders & Billing', sub: 'Manage online orders, counter bills, split payments & PDFs' },
    khata: { title: 'Khata Book (Debtors & Creditors)', sub: 'Track customer receivables, supplier payables, notes, photos & party ledgers' },
    products: { title: 'Product Catalog', sub: 'Manage items, sub-sub-categories, discounts, PDF imports & photos' },
    inventory: { title: 'Inventory & Stock Value', sub: 'Track stock levels per size, reorder alerts & 1-click stock valuation' },
    cashbook: { title: 'Cash Book, Purchases & Returns', sub: 'Track Today Galla, Cash Drawer, UPI Bank, AI bill scan & returns' },
    reports: { title: 'Reports & Balance Sheet', sub: 'GMROI Insights, Trading P&L, Balance Sheet & CA PDF Export' },
    karigar: { title: 'Karigar Loyalty (Dewasi ID)', sub: 'Approve Dewasi IDs, track total earned points, gift targets & payouts' },
  };

  const currentMeta = TAB_TITLES[activeTab] || TAB_TITLES.orders;return (
    <div className="suite-layout">
      <style>{`
        .suite-layout {
          display: flex;
          min-height: 100vh;
          background: var(--surface);
        }
        .suite-sidebar {
          width: 248px;
          flex-shrink: 0;
          background: #141816;
          color: #e2e8e4;
          display: flex;
          flex-direction: column;
          padding: 18px 14px;
          gap: 14px;
          position: sticky;
          top: 0;
          height: 100vh;
          overflow-y: auto;
        }
        .suite-nav-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .suite-nav-btn {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          padding: 10px 12px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: #cbd5cf;
          font-size: 0.87rem;
          font-weight: 500;
          text-align: left;
          transition: background 0.14s ease, color 0.14s ease;
        }
        .suite-nav-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }
        .suite-nav-btn.active {
          background: var(--green);
          color: #ffffff;
          font-weight: 700;
        }
        .suite-nav-pill {
          font-size: 0.72rem;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.12);
          color: #e2e8e4;
        }
        .suite-nav-btn.active .suite-nav-pill {
          background: rgba(255, 255, 255, 0.24);
          color: #ffffff;
        }
        .suite-main {
          flex: 1;
          min-width: 0;
          padding: 22px 26px 48px;
        }
        .suite-section-head {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
        }
        @media (max-width: 960px) {
          .suite-layout {
            flex-direction: column;
          }
          .suite-sidebar {
            width: 100%;
            height: auto;
            position: static;
            padding: 12px 14px;
            gap: 10px;
          }
          .suite-nav-list {
            flex-direction: row;
            overflow-x: auto;
            padding-bottom: 4px;
          }
          .suite-nav-btn {
            width: auto;
            white-space: nowrap;
            gap: 8px;
          }
          .suite-sidebar-footer {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
          }
          .suite-main {
            padding: 16px 14px 40px;
          }
        }
      `}</style>

      <aside className="suite-sidebar">
        <div>
          <strong style={{ fontSize: '1.1rem', color: '#ffffff', display: 'block' }}>
            DEWASI MART
          </strong>
          <span style={{ fontSize: '0.74rem', color: '#86efac' }}>
            {isOwnerUnlocked ? 'Owner Unlocked' : 'Staff Mode'} &bull; Jojawar
          </span>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-full"
          style={{ padding: '11px 14px', fontSize: '0.92rem' }}
          onClick={() => setShowCounterBill(true)}
        >
          + Counter POS (New Bill)
        </button>

        <nav className="suite-nav-list" aria-label="Admin sections">
          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('orders');
              loadAdminOrders();
            }}
          >
            <span>1. Orders &amp; Bills</span>
            <span className="suite-nav-pill">{adminOrders.length}</span>
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'khata' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('khata');
              loadAdminOrders();
            }}
          >
            <span>2. Khata (Debt &amp; Cred)</span>
            <span className="suite-nav-pill">{formatINR(metrics.totalUdhaar)}</span>
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            <span>3. Products</span>
            <span className="suite-nav-pill">{products.length}</span>
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('inventory');
              setStockFilter('all');
            }}
          >
            <span>4. Inventory &amp; Stock</span>
            {metrics.outOfStock + metrics.lowStock > 0 && (
              <span className="suite-nav-pill">{metrics.lowStock + metrics.outOfStock}</span>
            )}
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'cashbook' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('cashbook');
              loadAdminOrders();
            }}
          >
            <span>5. Cash Book &amp; Purchases</span>
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() =>
              requireOwnerAuth('View Profit Reports & Balance Sheet', () => {
                loadAdminOrders();
                setActiveTab('reports');
              })
            }
          >
            <span>6. Reports &amp; Balance Sheet</span>
            {!isOwnerUnlocked && <span className="suite-nav-pill">Lock</span>}
          </button>

          <button
            type="button"
            className="suite-nav-btn"
            onClick={() => setQrModalData({ amount: '', note: '' })}
          >
            <span>7. UPI QR Generator</span>
          </button>

          <button
            type="button"
            className="suite-nav-btn"
            onClick={() => setShowPaintCalc(true)}
          >
            <span>8. Paint Cost Calculator</span>
          </button>

          <button
            type="button"
            className="suite-nav-btn"
            onClick={() => setShowCatMedia(true)}
          >
            <span>9. Categories &amp; Logos</span>
          </button>

          <button
            type="button"
            className={`suite-nav-btn ${activeTab === 'karigar' ? 'active' : ''}`}
            onClick={() =>
              requireOwnerAuth('View Karigar Loyalty & Approvals', () => {
                loadAdminOrders();
                setActiveTab('karigar');
              })
            }
          >
            <span>10. Karigar Loyalty</span>
            {pendingKarigarAlerts > 0 ? (
              <span className="suite-nav-pill" style={{ background: '#b45309', color: '#fff' }}>
                {pendingKarigarAlerts} New
              </span>
            ) : !isOwnerUnlocked ? (
              <span className="suite-nav-pill">Lock</span>
            ) : null}
          </button>

          <button
            type="button"
            className="suite-nav-btn"
            onClick={() => setShowPlumbingPricing(true)}
          >
            <span>11. Plumbing Discounts &amp; PDF</span>
          </button>

          <button
            type="button"
            className="suite-nav-btn"
            onClick={() => setShowAiSettings(true)}
          >
            <span>12. AI Assistant &amp; Key</span>
            <span
              className="suite-nav-pill"
              style={
                aiSettings?.geminiApiKey
                  ? { background: '#15803d', color: '#ffffff' }
                  : { background: '#b45309', color: '#ffffff' }
              }
            >
              {aiSettings?.geminiApiKey ? 'ON' : 'Setup'}
            </span>
          </button>
        </nav>

        <div
          className="suite-sidebar-footer"
          style={{
            marginTop: 'auto',
            paddingTop: '14px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-full"
            onClick={() => {
              if (isOwnerUnlocked) {
                lockOwnerAccess();
                if (activeTab === 'reports' || activeTab === 'karigar') {
                  setActiveTab('orders');
                }
              } else {
                requireOwnerAuth('Unlock Owner Mode', () => {});
              }
            }}
          >
            {isOwnerUnlocked ? 'Lock Owner Access' : 'Unlock Owner Mode'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-full"
            style={{ color: '#cbd5cf' }}
            onClick={() => navigate('home')}
          >
            View Online Storefront
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-full"
            style={{ color: '#9ca3af', fontSize: '0.76rem' }}
            onClick={handleResetCatalog}
          >
            Restore Starter Items
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm btn-full"
            onClick={handleLogout}
          >
            Sign Out ({adminUser.email.split('@')[0]})
          </button>
        </div>
      </aside>

      <main className="suite-main">
        <div className="admin-stats" style={{ marginTop: 0, marginBottom: '20px' }}>
          <div className="stat-card">
            <span>Today&apos;s Sales ({metrics.todayCount} bills)</span>
            <strong style={{ color: 'var(--green-dark)' }}>{formatINR(metrics.todayRevenue)}</strong>
          </div>
          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('inventory');
              setStockFilter('low');
            }}
          >
            <span>Stock Alerts ({metrics.totalProducts} items)</span>
            <strong style={{ color: metrics.outOfStock > 0 ? 'var(--danger)' : 'var(--text)' }}>
              {metrics.lowStock} Low / {metrics.outOfStock} Out
            </strong>
          </div>
          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('orders');
              setOrderStatusFilter('Pending Confirmation');
            }}
          >
            <span>Pending / Total Bills</span>
            <strong>
              {metrics.pendingOrders} / {metrics.totalOrders}
            </strong>
          </div>
          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={() => setActiveTab('khata')}
          >
            <span>Market Udhaar (Stock Cost: {formatINR(metrics.totalStockCostValue)})</span>
            <strong style={{ color: metrics.totalUdhaar > 0 ? 'var(--danger)' : 'var(--green-dark)' }}>
              {formatINR(metrics.totalUdhaar)}
            </strong>
          </div>
        </div>

        <div className="suite-section-head">
          <div>
            <h1 style={{ fontSize: '1.4rem' }}>{currentMeta.title}</h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{currentMeta.sub}</p>
          </div>

          {activeTab === 'products' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <VoiceInputButton
                label="Speak New Product (AI)"
                busy={voiceProductBusy}
                onAudioCaptured={(audioBlob) => handleVoiceFillProduct({ audioBlob })}
                onTextSubmit={(textPrompt) => handleVoiceFillProduct({ textPrompt })}
                onError={(msg) => showToast(msg)}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPlumbingPricing(true)}>
                Plumbing Discounts &amp; PDF
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCatMedia(true)}>
                Categories &amp; Logos
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPaintCalc(true)}>
                Paint Calculator
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportProductsCsv}>
                Export CSV
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenNew}>
                + Add Product
              </button>
            </div>
          )}

          {activeTab === 'inventory' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportReorderCsv}
              >
                Reorder CSV ({reorderRows.length})
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleCopyReorderList}
              >
                Copy Reorder List (WhatsApp)
              </button>
            </div>
          )}

          {activeTab === 'orders' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportOrdersCsv}>
                Export Orders CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={loadAdminOrders}>
                Refresh
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCounterBill(true)}>
                + New Counter POS
              </button>
            </div>
          )}
        </div>

        {editingForm && activeTab === 'products' && (
          <div className="card-box" style={{ marginBottom: '22px', borderColor: 'var(--green)' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '14px',
              }}
            >
              <h2 style={{ fontSize: '1.1rem' }}>
                {isNewProduct ? 'Add New Product' : 'Edit Product'}
              </h2>
              <VoiceInputButton
                label="Fill with Voice (AI)"
                busy={voiceProductBusy}
                onAudioCaptured={(audioBlob) => handleVoiceFillProduct({ audioBlob })}
                onTextSubmit={(textPrompt) => handleVoiceFillProduct({ textPrompt })}
                onError={(msg) => setFormError(msg)}
              />
            </div>

            {formError && (
              <div className="alert alert-error" style={{ marginBottom: '12px' }}>
                {formError}
              </div>
            )}

            {possibleDuplicates.length > 0 && (
              <div className="alert alert-info" style={{ marginBottom: '14px' }}>
                <strong>Possible duplicate item already in your shop:</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                  {possibleDuplicates.map((dup) => (
                    <div
                      key={dup.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        background: '#ffffff',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #fde68a',
                      }}
                    >
                      <span style={{ fontSize: '0.84rem', color: 'var(--text)' }}>
                        <strong>{dup.name}</strong> ({dup.sku}) &bull; {formatINR(dup.price)} &bull; Stock: {getProductStockMetrics(dup).totalUnits}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleOpenEdit(dup)}
                      >
                        Edit Existing
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveProduct}>
              <div className="form-grid">
                <div className="form-field">
                  <label>Product Name *</label>
                  <input
                    className="input-control"
                    placeholder="Type name (auto-checks duplicates)..."
                    value={editingForm.name}
                    onChange={(e) => setEditingForm({ ...editingForm, name: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>SKU</label>
                  <input
                    className="input-control"
                    value={editingForm.sku}
                    onChange={(e) => setEditingForm({ ...editingForm, sku: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Category</label>
                  <select
                    className="select-control"
                    value={editingForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const nextSubs = subCategoriesList.filter((s) => s.parentCategory === nextCat);
                      const nextSub = nextSubs[0]?.name || '';
                      const rule = pricingRules?.[getRuleKey(nextCat, nextSub)];
                      setEditingForm((prev) =>
                        applyListPricingToForm({
                          ...prev,
                          category: nextCat,
                          subCategory: nextSub,
                          subSubCategory: '',
                          purchaseDiscPct: rule ? String(rule.purchaseDiscPct || '') : prev.purchaseDiscPct,
                          sellingDiscPct: rule ? String(rule.sellingDiscPct || '') : prev.sellingDiscPct,
                        })
                      );
                    }}
                  >
                    {categoriesList.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {editingCategorySubs.length > 0 && (
                  <div className="form-field">
                    <label>Sub-Category</label>
                    <select
                      className="select-control"
                      value={editingForm.subCategory || editingCategorySubs[0]?.name || ''}
                      onChange={(e) => {
                        const nextSub = e.target.value;
                        const rule =
                          (editingForm.subSubCategory &&
                            pricingRules?.[
                              getRuleKey(
                                editingForm.category,
                                nextSub,
                                editingForm.subSubCategory
                              )
                            ]) ||
                          pricingRules?.[getRuleKey(editingForm.category, nextSub)];
                        setEditingForm((prev) =>
                          applyListPricingToForm({
                            ...prev,
                            subCategory: nextSub,
                            purchaseDiscPct: rule ? String(rule.purchaseDiscPct || '') : prev.purchaseDiscPct,
                            sellingDiscPct: rule ? String(rule.sellingDiscPct || '') : prev.sellingDiscPct,
                          })
                        );
                      }}
                    >
                      {editingCategorySubs.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.label || s.name} ({s.name})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-field">
                  <label>Sub-Sub-Category / Company (optional)</label>
                  <input
                    list="subsub-edit-list"
                    className="input-control"
                    placeholder="e.g., King (shows in top bar)"
                    value={editingForm.subSubCategory || ''}
                    onChange={(e) => {
                      const nextSS = e.target.value;
                      const rule =
                        (nextSS &&
                          pricingRules?.[
                            getRuleKey(editingForm.category, editingForm.subCategory, nextSS)
                          ]) ||
                        pricingRules?.[
                          getRuleKey(editingForm.category, editingForm.subCategory)
                        ];
                      setEditingForm((prev) =>
                        applyListPricingToForm({
                          ...prev,
                          subSubCategory: nextSS,
                          purchaseDiscPct: rule ? String(rule.purchaseDiscPct || '') : prev.purchaseDiscPct,
                          sellingDiscPct: rule ? String(rule.sellingDiscPct || '') : prev.sellingDiscPct,
                        })
                      );
                    }}
                  />
                  <datalist id="subsub-edit-list">
                    {editingSubSubs.map((ss) => (
                      <option key={ss} value={ss} />
                    ))}
                  </datalist>
                </div>

                <div className="form-field">
                  <label>Default Pack / Unit *</label>
                  <input
                    className="input-control"
                    placeholder='e.g., 1/2", 20 Ltr, 1 Piece'
                    value={editingForm.unit}
                    onChange={(e) => setEditingForm({ ...editingForm, unit: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Stock Quantity (Auto-summed if sizes added) *</label>
                  <input
                    type="number"
                    className="input-control"
                    value={editingForm.stock}
                    onChange={(e) => setEditingForm({ ...editingForm, stock: e.target.value })}
                  />
                </div>

                <div
                  className="form-field full"
                  style={{
                    background: 'var(--green-soft)',
                    border: '1px solid var(--green-border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <strong style={{ fontSize: '0.84rem', color: 'var(--green-dark)' }}>
                      Optional: Auto-Calculate from Company List Price (Works on Single Item &amp; All Size Options Below)
                    </strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                      onClick={() => setShowPlumbingPricing(true)}
                    >
                      Edit Sub-Category Discounts
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
                    <div className="form-field">
                      <label style={{ fontSize: '0.76rem' }}>Single Item List Price (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className="input-control"
                        placeholder="e.g., 637"
                        value={editingForm.listPrice}
                        onChange={(e) =>
                          setEditingForm((prev) =>
                            applyListPricingToForm({ ...prev, listPrice: e.target.value })
                          )
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label style={{ fontSize: '0.76rem' }}>Purchase Disc (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="95"
                        step="any"
                        className="input-control"
                        placeholder="e.g., 62"
                        value={editingForm.purchaseDiscPct}
                        onChange={(e) =>
                          setEditingForm((prev) =>
                            applyListPricingToForm({ ...prev, purchaseDiscPct: e.target.value })
                          )
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label style={{ fontSize: '0.76rem' }}>Selling Disc (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="95"
                        step="any"
                        className="input-control"
                        placeholder="e.g., 52"
                        value={editingForm.sellingDiscPct}
                        onChange={(e) =>
                          setEditingForm((prev) =>
                            applyListPricingToForm({ ...prev, sellingDiscPct: e.target.value })
                          )
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Clean Multi-Size / Pack Options Editor */}
                <div
                  className="form-field full"
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '8px',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>
                        Different Sizes / Pack Options (1 Product &rarr; Multiple Sizes like 1/2&quot;, 3/4&quot;, 1&quot;, 1 1/4&quot;)
                      </strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Just type <strong>List ₹</strong> &amp; <strong>Stock</strong> on each size row!
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {(editingForm.variants || []).some((v) => v.brand) && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={handleCleanDuplicateVariants}
                        >
                          Remove Mixed Brand Rows
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleApplyPlumbingSizePreset}
                      >
                        + Quick: 1/2&quot; to 2&quot;
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleApplyPaintPackPreset}
                      >
                        + Quick: 20L / 10L / 4L / 1L
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleAddVariantRow('')}
                      >
                        + Add Size
                      </button>
                    </div>
                  </div>

                  {(editingForm.variants || []).length > 0 && (
                    <div style={{ overflowX: 'auto', marginTop: '8px' }}>
                      <div style={{ minWidth: '640px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 0.9fr 0.9fr 0.9fr 0.9fr 0.7fr auto',
                            gap: '6px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            color: 'var(--text-muted)',
                            padding: '0 2px',
                          }}
                        >
                          <span>Size / Pack *</span>
                          <span>List ₹</span>
                          <span>Cost ₹</span>
                          <span>Sell ₹ *</span>
                          <span>MRP ₹</span>
                          <span>Stock</span>
                          <span>Del</span>
                        </div>

                        {editingForm.variants.map((v, idx) => (
                          <div
                            key={v.id || idx}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 0.9fr 0.9fr 0.9fr 0.9fr 0.7fr auto',
                              gap: '6px',
                              alignItems: 'center',
                            }}
                          >
                            <input
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem', fontWeight: 600 }}
                              placeholder='e.g. 1/2"'
                              value={v.unit}
                              onChange={(e) => handleUpdateVariantRow(idx, 'unit', e.target.value)}
                            />
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem', borderColor: 'var(--green)' }}
                              placeholder="List ₹"
                              value={v.listPrice || ''}
                              onChange={(e) => handleUpdateVariantRow(idx, 'listPrice', e.target.value)}
                            />
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                              placeholder="Cost ₹"
                              value={v.purchasePrice}
                              onChange={(e) =>
                                handleUpdateVariantRow(idx, 'purchasePrice', e.target.value)
                              }
                            />
                            <input
                              type="number"
                              min="1"
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem', fontWeight: 700 }}
                              placeholder="Sell ₹ *"
                              value={v.price}
                              onChange={(e) => handleUpdateVariantRow(idx, 'price', e.target.value)}
                            />
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                              placeholder="MRP ₹"
                              value={v.mrp}
                              onChange={(e) => handleUpdateVariantRow(idx, 'mrp', e.target.value)}
                            />
                            <input
                              type="number"
                              min="0"
                              className="input-control"
                              style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                              placeholder="Stock"
                              value={v.stock}
                              onChange={(e) => handleUpdateVariantRow(idx, 'stock', e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleRemoveVariantRow(idx)}
                            >
                              X
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="form-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Purchase Price / Cost (INR)</label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.75rem', padding: '2px 6px', color: 'var(--green-dark)' }}
                      onClick={() => setShowPaintCalc(true)}
                    >
                      Paint Calculator
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder="Auto-filled if using List Price / Size Options"
                    value={editingForm.purchasePrice}
                    onChange={(e) => setEditingForm({ ...editingForm, purchasePrice: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Selling Price (INR) *</label>
                  <input
                    type="number"
                    className="input-control"
                    placeholder="Auto-filled if using List Price / Size Options"
                    value={editingForm.price}
                    onChange={(e) => setEditingForm({ ...editingForm, price: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>MRP (INR)</label>
                  <input
                    type="number"
                    className="input-control"
                    value={editingForm.mrp}
                    onChange={(e) => setEditingForm({ ...editingForm, mrp: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Inclusive GST % (for Profit Insights)</label>
                  <select
                    className="select-control"
                    value={editingForm.gstRate}
                    onChange={(e) => setEditingForm({ ...editingForm, gstRate: e.target.value })}
                  >
                    <option value="">Not Set</option>
                    <option value="0">0% (Exempt / Composition)</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                    <option value="28">28% GST</option>
                  </select>
                </div>
                <div className="form-field full">
                  <label>Badge Label (optional)</label>
                  <input
                    className="input-control"
                    placeholder="e.g., Best Seller, ISI Grade"
                    value={editingForm.badge}
                    onChange={(e) => setEditingForm({ ...editingForm, badge: e.target.value })}
                  />
                </div>

                <div className="form-field full">
                  <label>Product Photo (Upload from Computer or Paste Image URL)</label>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '14px',
                      alignItems: 'center',
                      padding: '12px',
                      border: '1px dashed var(--border-strong)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--surface)',
                    }}
                  >
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={uploadingImg}
                        style={{ fontSize: '0.84rem' }}
                      />
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {uploadingImg
                          ? 'Optimizing image...'
                          : 'Choose JPG, PNG, or WEBP from your device.'}
                      </div>
                    </div>

                    {editingForm.imageUrl && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }}>
                        <img
                          src={editingForm.imageUrl}
                          alt="Preview"
                          style={{
                            width: '64px',
                            height: '64px',
                            objectFit: 'contain',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: '#ffffff',
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setEditingForm({ ...editingForm, imageUrl: '' })}
                        >
                          Remove Photo
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    className="input-control"
                    style={{ marginTop: '8px' }}
                    placeholder="Optional: or paste image URL / path"
                    value={
                      editingForm.imageUrl.startsWith('data:') ? '' : editingForm.imageUrl
                    }
                    onChange={(e) => setEditingForm({ ...editingForm, imageUrl: e.target.value })}
                  />
                </div>

                <div className="form-field full">
                  <label>Description</label>
                  <textarea
                    rows={3}
                    className="input-control"
                    value={editingForm.description}
                    onChange={(e) => setEditingForm({ ...editingForm, description: e.target.value })}
                  />
                </div>
                <div className="form-field full" style={{ flexDirection: 'row', gap: '20px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={editingForm.featured}
                      onChange={(e) =>
                        setEditingForm({ ...editingForm, featured: e.target.checked })
                      }
                    />
                    Featured on Homepage
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={editingForm.bestseller}
                      onChange={(e) =>
                        setEditingForm({ ...editingForm, bestseller: e.target.checked })
                      }
                    />
                    Mark as Best Seller
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={saving || uploadingImg}
                >
                  {saving ? 'Saving to Cloud...' : 'Save Product'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setEditingForm(null);
                    setIsNewProduct(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {(activeTab === 'products' || activeTab === 'inventory') && (
          <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <input
                type="text"
                className="input-control"
                style={{ flex: '1 1 240px' }}
                placeholder="Search item by name, company, SKU, or size..."
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
              />

              <select
                className="select-control"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
              >
                <option value="All">All Categories ({products.length})</option>
                {categoriesList.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({categoryCounts[c.name] || 0})
                  </option>
                ))}
              </select>

              {activeTab === 'inventory' && (
                <select
                  className="select-control"
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value)}
                >
                  <option value="all">All Stock Levels</option>
                  <option value="low">Low Stock (1 - 10)</option>
                  <option value="out">Out of Stock (0)</option>
                </select>
              )}

              <select
                className="select-control"
                value={prodSort}
                onChange={(e) => setProdSort(e.target.value)}
              >
                <option value="name-asc">Sort: Name (A - Z)</option>
                <option value="stock-asc">Sort: Lowest Stock First</option>
                <option value="price-asc">Sort: Price Low to High</option>
                <option value="price-desc">Sort: Price High to Low</option>
              </select>

              {(prodSearch || prodCategory !== 'All' || stockFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setProdSearch('');
                    setProdCategory('All');
                    setStockFilter('all');
                  }}
                >
                  Reset
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', marginTop: '10px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <span>Showing <strong>{filteredProducts.length}</strong> of {products.length} item(s)</span>
              {activeTab === 'inventory' && (
                <span>
                  Stock Value (Purchase Cost): <strong style={{ color: 'var(--green-dark)' }}>{formatINR(stockValuationShown.atCost)}</strong>
                  {' '}| At Sale Price: <strong>{formatINR(stockValuationShown.atSale)}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {activeTab === 'products' && (
          <div className="table-wrap">
            {filteredProducts.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No matching products found.{' '}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginLeft: '8px' }}
                  onClick={handleOpenNew}
                >
                  + Add Product
                </button>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Photo / SKU</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Cost / Sale Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const sm = getProductStockMetrics(p);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {p.imageUrl ? (
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '6px', border: '1px solid var(--border)', background: '#fff' }}
                              />
                            ) : (
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-light)', padding: '4px 6px', border: '1px solid var(--border)', borderRadius: '6px' }}>
                                No img
                              </span>
                            )}
                            <span style={{ fontSize: '0.8rem' }}>{p.sku}</span>
                          </div>
                        </td>
                        <td>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            {p.unit}
                            {sm.hasVariants ? ` • ${sm.variants.length} size options` : ''}
                            {p.gstRate !== undefined && p.gstRate !== null
                              ? ` • ${p.gstRate}% GST`
                              : ''}
                            {p.featured ? ' • Featured' : ''}
                            {p.bestseller ? ' • Best Seller' : ''}
                          </div>
                        </td>
                        <td>
                          {p.category}
                          {(p.subCategory || p.category === 'Paints') && (
                            <div style={{ fontSize: '0.73rem', color: 'var(--green-dark)' }}>
                              {p.subCategory || inferPaintSubCategory(p)}
                              {p.subSubCategory ? ` › ${p.subSubCategory}` : ''}
                            </div>
                          )}
                        </td>
                        <td>
                          <strong>{formatINR(p.price)}</strong>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Cost: {p.purchasePrice ? formatINR(p.purchasePrice) : 'Not set'}
                            {p.sellingDiscPct ? ` • -${p.sellingDiscPct}% off List` : ''}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${
                              sm.totalUnits <= 0 ? 'status-out' : sm.hasLow ? 'status-low' : 'status-ok'
                            }`}
                          >
                            {sm.totalUnits}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleOpenEdit(p)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCloneProduct(p)}
                              title="Clone this product to quickly add another color or size"
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteProduct(p)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="table-wrap">
            {filteredProducts.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No items match this inventory filter.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product &amp; Size</th>
                    <th>Category</th>
                    <th>Stock Value (Cost)</th>
                    <th>Current Stock</th>
                    <th>Quick Adjust / Set Exact</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const sm = getProductStockMetrics(p);
                    const statusClass =
                      sm.totalUnits <= 0 ? 'status-out' : sm.hasLow ? 'status-low' : 'status-ok';

                    return (
                      <React.Fragment key={p.id}>
                        <tr style={sm.hasVariants ? { background: 'var(--surface)' } : undefined}>
                          <td>
                            <strong>{p.name}</strong>
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              {p.sku} &bull; {sm.hasVariants ? `${sm.variants.length} sub-sizes` : p.unit}
                            </div>
                          </td>
                          <td>{p.category}</td>
                          <td>
                            <strong>{formatINR(sm.totalCostVal)}</strong>
                            {!sm.hasVariants && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                @{formatINR(p.purchasePrice || 0)} cost
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`status-pill ${statusClass}`}>
                              {sm.totalUnits} units{sm.hasVariants ? ' total' : ''}
                            </span>
                          </td>
                          <td>
                            {sm.hasVariants ? (
                              <span style={{ fontSize: '0.78rem', color: 'var(--green-dark)', fontWeight: 600 }}>
                                Adjust each size below &darr;
                              </span>
                            ) : (
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleQuickStockChange(p, -1)}
                                >
                                  -1
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleQuickStockChange(p, 5)}
                                >
                                  +5
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => handleQuickStockChange(p, 20)}
                                >
                                  +20
                                </button>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Qty"
                                  value={customStockInputs[p.id] ?? ''}
                                  onChange={(e) =>
                                    setCustomStockInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                                  }
                                  className="input-control"
                                  style={{ width: '74px', padding: '6px 8px', fontSize: '0.82rem' }}
                                />
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleSetCustomStock(p)}
                                >
                                  Set
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>

                        {sm.hasVariants &&
                          sm.variants.map((v) => {
                            const vQty = Math.max(0, Number(v.stock) || 0);
                            const vCost = Number(v.purchasePrice || p.purchasePrice || 0);
                            const vStatus =
                              vQty <= 0 ? 'status-out' : vQty <= 10 ? 'status-low' : 'status-ok';
                            const inputKey = `${p.id}__${v.id}`;

                            return (
                              <tr key={inputKey}>
                                <td style={{ paddingLeft: '28px' }}>
                                  <strong style={{ color: 'var(--green-dark)' }}>
                                    &lfloor; {v.unit}
                                  </strong>
                                  <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                                    Sell: {formatINR(v.price)}
                                  </div>
                                </td>
                                <td style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>
                                  Size Option
                                </td>
                                <td>
                                  <strong>{formatINR(vQty * vCost)}</strong>
                                  <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                                    @{formatINR(vCost)} cost
                                  </div>
                                </td>
                                <td>
                                  <span className={`status-pill ${vStatus}`}>{vQty} units</span>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => handleQuickVariantStockChange(p, v.id, -1)}
                                    >
                                      -1
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => handleQuickVariantStockChange(p, v.id, 5)}
                                    >
                                      +5
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => handleQuickVariantStockChange(p, v.id, 20)}
                                    >
                                      +20
                                    </button>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder="Qty"
                                      value={customStockInputs[inputKey] ?? ''}
                                      onChange={(e) =>
                                        setCustomStockInputs((prev) => ({
                                          ...prev,
                                          [inputKey]: e.target.value,
                                        }))
                                      }
                                      className="input-control"
                                      style={{ width: '74px', padding: '6px 8px', fontSize: '0.82rem' }}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => handleSetCustomVariantStock(p, v.id)}
                                    >
                                      Set
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <>
            <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <input
                  type="text"
                  className="input-control"
                  style={{ flex: '1 1 240px' }}
                  placeholder="Search bill/order by ID, customer name, phone, or village..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                <select
                  className="select-control"
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                >
                  <option value="All">All Orders &amp; Bills ({adminOrders.length})</option>
                  <option value="UDHAAR">With Balance Due (Udhaar)</option>
                  <option value="Pending Confirmation">Pending Confirmation</option>
                  <option value="WhatsApp Pending">WhatsApp Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Dispatched">Dispatched</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                {(orderSearch || orderStatusFilter !== 'All') && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setOrderSearch('');
                      setOrderStatusFilter('All');
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div style={{ marginTop: '8px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Showing <strong>{filteredOrders.length}</strong> of {adminOrders.length} bill(s)
              </div>
            </div>

            <div className="table-wrap">
              {filteredOrders.length === 0 ? (
                <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No matching orders or bills found.
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Bill / Order ID</th>
                      <th>Customer &amp; Village</th>
                      <th>Items</th>
                      <th>Total / Due</th>
                      <th>Status</th>
                      <th>PDF &amp; Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => {
                      const hasPaidInfo =
                        o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
                      const isKhata =
                        hasPaidInfo ||
                        o.paymentMethod === 'Udhaar / Credit' ||
                        o.paymentMethod === 'Payment Pending' ||
                        o.source === 'Shop Counter' ||
                        Number(o.returnCreditApplied || 0) > 0;
                      const paidVal = hasPaidInfo ? Math.max(0, Number(o.paidAmount) || 0) : 0;
                      const rawDue = isKhata
                        ? Math.max(0, Number(o.total) - paidVal - Number(o.returnCreditApplied || 0))
                        : 0;
                      const balanceDue = rawDue < 0.5 ? 0 : Math.round(rawDue);
                      return (
                        <tr key={o.id}>
                          <td>
                            <strong>{o.id}</strong>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              {new Date(o.createdAt).toLocaleString('en-IN')}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
                              {o.paymentMethod}
                              {o.source ? ` • ${o.source}` : ''}
                            </div>
                          </td>
                          <td>
                            <strong>{o.customer?.name}</strong>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {o.customer?.phone} &bull; {o.customer?.address}, {o.customer?.village} (
                              {o.customer?.pincode})
                            </div>
                          </td>
                          <td>
                            {(o.items || []).map((i, idx) => (
                              <div key={`${i.productId}-${idx}`} style={{ fontSize: '0.8rem' }}>
                                {i.name} {i.unit ? `(${i.unit})` : ''} &times; {i.quantity}
                              </div>
                            ))}
                          </td>
                          <td>
                            <strong>{formatINR(o.total)}</strong>
                            {o.discount > 0 && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--green-dark)' }}>
                                Disc: -{formatINR(o.discount)}
                              </div>
                            )}
                            {Number(o.returnCreditApplied || 0) > 0 && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--green-dark)' }}>
                                Ret Credit: -{formatINR(o.returnCreditApplied)}
                              </div>
                            )}
                            {o.paymentMethod === 'Payment Pending' && (
                              <div style={{ marginTop: '3px' }}>
                                <span className="status-pill status-low">Awaiting Pay</span>
                              </div>
                            )}
                            {balanceDue > 0 && o.paymentMethod !== 'Payment Pending' && (
                              <div style={{ marginTop: '3px' }}>
                                <span className="status-pill status-out">
                                  Due: {formatINR(balanceDue)}
                                </span>
                              </div>
                            )}
                          </td>
                          <td>
                            <select
                              className="select-control"
                              value={o.status}
                              onChange={(e) => updateOrderStatusAdmin(o.id, e.target.value)}
                            >
                              <option value="Pending Confirmation">Pending Confirmation</option>
                              <option value="WhatsApp Pending">WhatsApp Pending</option>
                              <option value="Confirmed">Confirmed</option>
                              <option value="Dispatched">Dispatched</option>
                              <option value="Delivered">Delivered</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setActiveBillOrderId(o.id)}
                              >
                                Bill / PDF
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  downloadBillPdf(o);
                                  showToast('PDF downloaded!');
                                }}
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => shareBillPdf(o, showToast)}
                              >
                                Share
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDeleteOrder(o)}
                              >
                                Del
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}

        {activeTab === 'khata' && (
          <KhataTab
            orders={adminOrders}
            purchases={adminPurchases}
            returns={adminReturns}
            onRecordPayments={recordKhataPaymentsAdmin}
            onRecordSupplierPayments={recordSupplierPaymentsAdmin}
            onCreatePurchase={createPurchaseAdmin}
            onDeletePurchase={(id) =>
              requireOwnerAuth('Delete Supplier Ledger Entry', () => deletePurchaseAdmin(id))
            }
            onOpenBill={(id) => setActiveBillOrderId(id)}
            onOpenQr={(amount, note) => setQrModalData({ amount, note })}
            showToast={showToast}
          />
        )}

        {activeTab === 'cashbook' && (
          <CashBookTab
            products={products}
            categoriesList={categoriesList}
            orders={adminOrders}
            purchases={adminPurchases}
            returns={adminReturns}
            expenses={adminExpenses}
            aiSettings={aiSettings}
            onOpenAiSettings={() => setShowAiSettings(true)}
            onQuickCreateProducts={quickCreateProductsAdmin}
            onSaveExpense={saveExpenseAdmin}
            onDeleteExpense={deleteExpenseAdmin}
            onCreatePurchase={createPurchaseAdmin}
            onUpdatePurchasePayment={updatePurchasePaymentAdmin}
            onDeletePurchase={deletePurchaseAdmin}
            onCreateReturn={createSalesReturnAdmin}
            onDeleteReturn={deleteReturnAdmin}
            requireOwnerAuth={requireOwnerAuth}
            showToast={showToast}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab
            products={products}
            categoriesList={categoriesList}
            orders={adminOrders}
            purchases={adminPurchases}
            returns={adminReturns}
            expenses={adminExpenses}
            inventorySnapshots={inventorySnapshots}
            accountingSettings={accountingSettings}
            onSaveAccountingSettings={saveAccountingSettingsAdmin}
            onBulkSetCategoryGst={bulkSetCategoryGstAdmin}
            showToast={showToast}
          />
        )}

        {activeTab === 'karigar' && (
          <KarigarLoyaltyTab
            karigars={karigars}
            karigarPoints={karigarPoints}
            karigarRedemptions={karigarRedemptions}
            karigarRegistrations={karigarRegistrations}
            karigarRedeemRequests={karigarRedeemRequests}
            loyaltySettings={loyaltySettings}
            orders={adminOrders}
            products={products}
            returns={adminReturns}
            categoriesList={categoriesList}
            onSaveKarigar={saveKarigarAdmin}
            onDeleteKarigar={deleteKarigarAdmin}
            onAwardBillPoints={awardKarigarPointsAdmin}
            onDeletePointEntry={deleteKarigarPointAdmin}
            onRedeemPoints={redeemKarigarPointsAdmin}
            onDeleteRedemption={deleteKarigarRedemptionAdmin}
            onApproveRegistration={approveKarigarRegistrationAdmin}
            onRejectRegistration={rejectKarigarRegistrationAdmin}
            onHandleRedeemRequest={handleKarigarRedeemRequestAdmin}
            onSaveLoyaltySettings={saveLoyaltySettingsAdmin}
            showToast={showToast}
          />
        )}
      </main>

      {activeBillOrder && (
        <BillModal
          order={activeBillOrder}
          onClose={() => setActiveBillOrderId(null)}
          onSaveUpdates={updateOrderDetailsAdmin}
          showToast={showToast}
        />
      )}

      {showCounterBill && (
        <CounterBillModal
          products={products}
          orders={adminOrders}
          karigars={karigars}
          aiSettings={aiSettings}
          onOpenAiSettings={() => setShowAiSettings(true)}
          onQuickAddKarigar={saveKarigarAdmin}
          onClose={() => setShowCounterBill(false)}
          onCreateBill={handleCreateCounterBill}
          showToast={showToast}
        />
      )}

      {qrModalData && (
        <QrGeneratorModal
          initialAmount={qrModalData.amount}
          initialNote={qrModalData.note}
          onClose={() => setQrModalData(null)}
          showToast={showToast}
        />
      )}

      {showPaintCalc && (
        <PaintCalculatorModal
          products={products}
          isEditingProduct={Boolean(editingForm)}
          onUseInProductForm={(roundedCost) => {
            setEditingForm((prev) => ({ ...prev, purchasePrice: String(roundedCost) }));
            setShowPaintCalc(false);
            showToast(`Applied ₹${roundedCost} to Purchase Price`);
          }}
          onSaveToProduct={handleSaveCalcCostToProduct}
          onClose={() => setShowPaintCalc(false)}
          showToast={showToast}
        />
      )}

      {showPlumbingPricing && (
        <PlumbingPricingModal
          categoriesList={categoriesList}
          subCategoriesList={subCategoriesList}
          subSubCategoriesList={subSubCategoriesList}
          products={products}
          pricingRules={pricingRules}
          aiSettings={aiSettings}
          onOpenAiSettings={() => setShowAiSettings(true)}
          onCreatePlumbingSubCategories={createPlumbingSubCategoriesAdmin}
          onSavePricingRules={savePricingRulesAdmin}
          onApplyDiscountsToSubCategory={applySubCategoryDiscountsAdmin}
          onBulkAddProducts={bulkAddProductsAdmin}
          onClose={() => setShowPlumbingPricing(false)}
          showToast={showToast}
        />
      )}

      {showCatMedia && (
        <CategoryMediaModal
          categoriesList={categoriesList}
          subCategoriesList={subCategoriesList}
          subSubCategoriesList={subSubCategoriesList}
          products={products}
          onSave={saveStorefrontMediaAdmin}
          onClose={() => setShowCatMedia(false)}
          showToast={showToast}
        />
      )}

      {showAiSettings && (
        <AiSettingsModal
          aiSettings={aiSettings}
          onSave={saveAiSettingsAdmin}
          onClose={() => setShowAiSettings(false)}
          showToast={showToast}
        />
      )}

      {pendingLockedAction && (
        <OwnerLockModal
          ownerPasswordSet={ownerPasswordSet}
          actionLabel={pendingLockedAction.label}
          onVerify={setupOrVerifyOwnerPassword}
          onClose={(verified) => {
            const cb = pendingLockedAction.callback;
            setPendingLockedAction(null);
            if (verified && cb) cb();
          }}
        />
      )}
    </div>
  );
}