import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { INITIAL_DEMO_PRODUCTS } from '../data/demoData';

const KEYS = {
  CART: 'dewasi_mart_cart_v1',
  CUSTOMER: 'dewasi_mart_customer_v1',
  MY_ORDERS: 'dewasi_mart_my_orders_v1',
  LAST_ORDER: 'dewasi_mart_last_order_v1',
  INV_SNAPSHOTS: 'dewasi_mart_inv_snapshots_v1',
};

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Storage read error for ${key}:`, err);
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Storage write error for ${key}:`, err);
  }
}

function getLocalTodayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

async function ensureProductsSeeded() {
  const snap = await getDocs(collection(db, 'products'));
  if (snap.empty) {
    const batch = writeBatch(db);
    INITIAL_DEMO_PRODUCTS.forEach((product) => {
      batch.set(doc(db, 'products', product.id), product);
    });
    await batch.commit();
  }
}

export const dataService = {
  async getProducts() {
    const snap = await getDocs(collection(db, 'products'));
    if (snap.empty) {
      return INITIAL_DEMO_PRODUCTS;
    }
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  },

  async saveProduct(product) {
    await ensureProductsSeeded();
    await setDoc(doc(db, 'products', product.id), product);
    return this.getProducts();
  },

  async batchSaveProducts(productsList = []) {
    if (!productsList.length) return this.getProducts();
    await ensureProductsSeeded();
    const batch = writeBatch(db);
    productsList.forEach((p) => {
      batch.set(doc(db, 'products', p.id), p);
    });
    await batch.commit();
    return this.getProducts();
  },

  async batchUpdateProductPrices(updates = []) {
    if (!updates.length) return this.getProducts();
    const batch = writeBatch(db);
    updates.forEach(({ id, fields }) => {
      batch.update(doc(db, 'products', id), fields);
    });
    await batch.commit();
    return this.getProducts();
  },

  async deleteProduct(productId) {
    await ensureProductsSeeded();
    await deleteDoc(doc(db, 'products', productId));
    return this.getProducts();
  },

  async bulkUpdateCategoryGst(categoryName, gstRate) {
    const snap = await getDocs(collection(db, 'products'));
    const batch = writeBatch(db);
    let hasChanges = false;

    snap.docs.forEach((d) => {
      const data = d.data();
      if (data.category === categoryName) {
        hasChanges = true;
        batch.update(doc(db, 'products', d.id), { gstRate: Number(gstRate) });
      }
    });

    if (hasChanges) {
      await batch.commit();
    }
    return this.getProducts();
  },

  async getPricingRules() {
    try {
      const snap = await getDoc(doc(db, 'settings', 'pricing'));
      return snap.exists() ? snap.data().rules || {} : {};
    } catch {
      return {};
    }
  },

  async savePricingRules(rules = {}) {
    await setDoc(
      doc(db, 'settings', 'pricing'),
      { rules, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return rules;
  },

  async getInventorySnapshots() {
    const localSnaps = readStorage(KEYS.INV_SNAPSHOTS, []);
    try {
      const snap = await getDocs(collection(db, 'inventorySnapshots'));
      const cloudSnaps = snap.docs.map((d) => ({ ...d.data(), date: d.id }));
      const mergedMap = new Map();
      localSnaps.forEach((s) => mergedMap.set(s.date, s));
      cloudSnaps.forEach((s) => mergedMap.set(s.date, s));
      const merged = Array.from(mergedMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      writeStorage(KEYS.INV_SNAPSHOTS, merged);
      return merged;
    } catch {
      return localSnaps;
    }
  },

  async saveTodayInventorySnapshot(productsList = []) {
    if (!productsList.length) return this.getInventorySnapshots();
    const todayYmd = getLocalTodayYmd();
    const snapshot = {
      date: todayYmd,
      updatedAt: new Date().toISOString(),
      items: productsList.map((p) => ({
        productId: p.id,
        name: p.name,
        category: p.category,
        stock: Number(p.stock) || 0,
        purchasePrice: Number(p.purchasePrice) || 0,
        gstRate: p.gstRate ?? null,
        ...(Array.isArray(p.variants) && p.variants.length > 0
          ? {
              variants: p.variants.map((v) => ({
                id: v.id,
                unit: v.unit,
                stock: Number(v.stock) || 0,
                purchasePrice: Number(v.purchasePrice || p.purchasePrice || 0),
              })),
            }
          : {}),
      })),
    };

    const localSnaps = readStorage(KEYS.INV_SNAPSHOTS, []);
    const filtered = localSnaps.filter((s) => s.date !== todayYmd);
    writeStorage(KEYS.INV_SNAPSHOTS, [...filtered, snapshot]);

    try {
      await setDoc(doc(db, 'inventorySnapshots', todayYmd), snapshot);
    } catch {
      // local snapshot fallback
    }

    return this.getInventorySnapshots();
  },

  async batchRenameCategory(renames = []) {
    if (renames.length === 0) return this.getProducts();
    const snap = await getDocs(collection(db, 'products'));
    const batch = writeBatch(db);
    let hasChanges = false;

    snap.docs.forEach((d) => {
      const data = d.data();
      const match = renames.find((r) => r.oldName === data.category);
      if (match) {
        hasChanges = true;
        batch.update(doc(db, 'products', d.id), { category: match.newName });
      }
    });
    if (hasChanges) {
      await batch.commit();
    }
    return this.getProducts();
  },

  async batchRenameSubCategory(subRenames = []) {
    if (subRenames.length === 0) return this.getProducts();
    const snap = await getDocs(collection(db, 'products'));
    const batch = writeBatch(db);
    let hasChanges = false;

    snap.docs.forEach((d) => {
      const data = d.data();
      const match = subRenames.find(
        (r) => r.parentCategory === data.category && r.oldName === data.subCategory
      );
      if (match) {
        hasChanges = true;
        batch.update(doc(db, 'products', d.id), { subCategory: match.newName });
      }
    });
    if (hasChanges) {
      await batch.commit();
    }
    return this.getProducts();
  },

  async batchRenameSubSubCategory(subSubRenames = []) {
    if (subSubRenames.length === 0) return this.getProducts();
    const snap = await getDocs(collection(db, 'products'));
    const batch = writeBatch(db);
    let hasChanges = false;

    snap.docs.forEach((d) => {
      const data = d.data();
      const match = subSubRenames.find(
        (r) =>
          r.parentCategory === data.category &&
          (r.parentSubCategory === 'All' || r.parentSubCategory === data.subCategory) &&
          r.oldName === data.subSubCategory
      );
      if (match) {
        hasChanges = true;
        batch.update(doc(db, 'products', d.id), { subSubCategory: match.newName });
      }
    });
    if (hasChanges) {
      await batch.commit();
    }
    return this.getProducts();
  },

  async resetDemoCatalog() {
    const batch = writeBatch(db);
    INITIAL_DEMO_PRODUCTS.forEach((product) => {
      batch.set(doc(db, 'products', product.id), product);
    });
    await batch.commit();
    return this.getProducts();
  },

  async getOrders() {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  },

  async getCustomerOrders(uid) {
    const q = query(collection(db, 'orders'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async getCustomerProfileCloud(uid) {
    const snap = await getDoc(doc(db, 'customers', uid));
    return snap.exists() ? snap.data() : null;
  },

  async saveCustomerProfileCloud(uid, profile) {
    await setDoc(
      doc(db, 'customers', uid),
      { ...profile, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  },

  async createOrder(orderPayload, uid = null) {
    const orderId = `DM-ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder = {
      ...orderPayload,
      id: orderId,
      userId: uid || null,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'orders', orderId), newOrder);

    if (uid && orderPayload.customer) {
      await setDoc(
        doc(db, 'customers', uid),
        { ...orderPayload.customer, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    }

    const myOrders = readStorage(KEYS.MY_ORDERS, []);
    writeStorage(KEYS.MY_ORDERS, [newOrder, ...myOrders]);
    writeStorage(KEYS.LAST_ORDER, newOrder);

    return { newOrder };
  },

  async updateOrderStatus(orderId, status) {
    await updateDoc(doc(db, 'orders', orderId), { status });
    return this.getOrders();
  },

  async updateOrderDetails(orderId, fields) {
    await updateDoc(doc(db, 'orders', orderId), fields);
    return this.getOrders();
  },

  async recordBillPayments(billUpdates) {
    const batch = writeBatch(db);
    billUpdates.forEach(({ orderId, paidAmount, paymentHistory }) => {
      batch.update(doc(db, 'orders', orderId), {
        paidAmount,
        paymentHistory,
      });
    });
    await batch.commit();
    return this.getOrders();
  },

  async createCounterBill(billPayload, deductStock = true) {
    const billId = `DM-BILL-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder = {
      ...billPayload,
      id: billId,
      userId: null,
      source: 'Shop Counter',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'orders', billId), newOrder);

    if (deductStock) {
      const snap = await getDocs(collection(db, 'products'));
      const batch = writeBatch(db);
      let hasStockChanges = false;
      snap.docs.forEach((d) => {
        const prod = d.data();
        if (Array.isArray(prod.variants) && prod.variants.length > 0) {
          let varChanged = false;
          const updatedVariants = prod.variants.map((v) => {
            const varSold = (billPayload.items || [])
              .filter((i) => i.productId === d.id && i.variantId === v.id)
              .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
            if (varSold > 0) {
              varChanged = true;
              return { ...v, stock: Math.max(0, Number(v.stock || 0) - varSold) };
            }
            return v;
          });
          const baseSold = (billPayload.items || [])
            .filter((i) => i.productId === d.id && !i.variantId)
            .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (varChanged || baseSold > 0) {
            hasStockChanges = true;
            const totalVarStock = updatedVariants.reduce(
              (sum, v) => sum + Math.max(0, Number(v.stock || 0)),
              0
            );
            batch.update(doc(db, 'products', d.id), {
              variants: updatedVariants,
              stock: varChanged ? totalVarStock : Math.max(0, Number(prod.stock || 0) - baseSold),
            });
          }
        } else {
          const sold = (billPayload.items || [])
            .filter((i) => i.productId === d.id)
            .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (sold > 0) {
            hasStockChanges = true;
            batch.update(doc(db, 'products', d.id), {
              stock: Math.max(0, Number(prod.stock || 0) - sold),
            });
          }
        }
      });
      if (hasStockChanges) {
        await batch.commit();
      }
    }

    const [orders, products] = await Promise.all([this.getOrders(), this.getProducts()]);
    return { newOrder, orders, products };
  },

  async deleteOrder(orderId) {
    await deleteDoc(doc(db, 'orders', orderId));
    return this.getOrders();
  },

  async getPurchases() {
    const q = query(collection(db, 'purchases'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  },

  async createPurchase(purchasePayload, addStock = true) {
    const purId = `DM-PUR-${Math.floor(1000 + Math.random() * 9000)}`;
    const newPurchase = {
      ...purchasePayload,
      id: purId,
      createdAt: purchasePayload.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'purchases', purId), newPurchase);

    if (addStock) {
      const snap = await getDocs(collection(db, 'products'));
      const batch = writeBatch(db);
      let hasUpdates = false;
      snap.docs.forEach((d) => {
        const prod = d.data();
        if (Array.isArray(prod.variants) && prod.variants.length > 0) {
          let varChanged = false;
          const updatedVariants = prod.variants.map((v) => {
            const varLines = (purchasePayload.items || []).filter(
              (i) => i.productId === d.id && i.variantId === v.id
            );
            const varQty = varLines.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
            if (varQty > 0) {
              varChanged = true;
              const latestVarCost =
                Number(varLines[varLines.length - 1].costPrice) ||
                Number(v.purchasePrice || 0);
              return {
                ...v,
                stock: Number(v.stock || 0) + varQty,
                purchasePrice: latestVarCost > 0 ? latestVarCost : Number(v.purchasePrice || 0),
              };
            }
            return v;
          });
          const baseLines = (purchasePayload.items || []).filter(
            (i) => i.productId === d.id && !i.variantId
          );
          const baseQty = baseLines.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (varChanged || baseQty > 0) {
            hasUpdates = true;
            const totalVarStock = updatedVariants.reduce(
              (sum, v) => sum + Math.max(0, Number(v.stock || 0)),
              0
            );
            batch.update(doc(db, 'products', d.id), {
              variants: updatedVariants,
              stock: varChanged ? totalVarStock : Number(prod.stock || 0) + baseQty,
            });
          }
        } else {
          const boughtLines = (purchasePayload.items || []).filter((i) => i.productId === d.id);
          const boughtQty = boughtLines.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (boughtQty > 0) {
            hasUpdates = true;
            const latestCost =
              Number(boughtLines[boughtLines.length - 1].costPrice) ||
              Number(prod.purchasePrice || 0);
            batch.update(doc(db, 'products', d.id), {
              stock: Number(prod.stock || 0) + boughtQty,
              purchasePrice: latestCost > 0 ? latestCost : Number(prod.purchasePrice || 0),
            });
          }
        }
      });
      if (hasUpdates) {
        await batch.commit();
      }
    }

    const [purchases, products] = await Promise.all([this.getPurchases(), this.getProducts()]);
    return { newPurchase, purchases, products };
  },

  async updatePurchasePayment(purchaseId, paidAmount) {
    await updateDoc(doc(db, 'purchases', purchaseId), { paidAmount });
    return this.getPurchases();
  },

  async recordPurchasePayments(purchaseUpdates = []) {
    const batch = writeBatch(db);
    purchaseUpdates.forEach(({ purchaseId, paidAmount, paymentHistory }) => {
      batch.update(doc(db, 'purchases', purchaseId), {
        paidAmount,
        paymentHistory,
      });
    });
    await batch.commit();
    return this.getPurchases();
  },

  async deletePurchase(purchaseId) {
    await deleteDoc(doc(db, 'purchases', purchaseId));
    return this.getPurchases();
  },

  async getReturns() {
    const q = query(collection(db, 'returns'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  },

  async createSalesReturn(returnPayload, restoreStock = true) {
    const retId = `DM-RET-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReturn = {
      ...returnPayload,
      id: retId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'returns', retId), newReturn);

    if (restoreStock) {
      const snap = await getDocs(collection(db, 'products'));
      const batch = writeBatch(db);
      let hasUpdates = false;
      snap.docs.forEach((d) => {
        const prod = d.data();
        if (Array.isArray(prod.variants) && prod.variants.length > 0) {
          let varChanged = false;
          const updatedVariants = prod.variants.map((v) => {
            const varRet = (returnPayload.items || [])
              .filter((i) => i.productId === d.id && i.variantId === v.id)
              .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
            if (varRet > 0) {
              varChanged = true;
              return { ...v, stock: Number(v.stock || 0) + varRet };
            }
            return v;
          });
          const baseRet = (returnPayload.items || [])
            .filter((i) => i.productId === d.id && !i.variantId)
            .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (varChanged || baseRet > 0) {
            hasUpdates = true;
            const totalVarStock = updatedVariants.reduce(
              (sum, v) => sum + Math.max(0, Number(v.stock || 0)),
              0
            );
            batch.update(doc(db, 'products', d.id), {
              variants: updatedVariants,
              stock: varChanged ? totalVarStock : Number(prod.stock || 0) + baseRet,
            });
          }
        } else {
          const returnedQty = (returnPayload.items || [])
            .filter((i) => i.productId === d.id)
            .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
          if (returnedQty > 0) {
            hasUpdates = true;
            batch.update(doc(db, 'products', d.id), {
              stock: Number(prod.stock || 0) + returnedQty,
            });
          }
        }
      });
      if (hasUpdates) {
        await batch.commit();
      }
    }

    if (returnPayload.orderId && returnPayload.refundMode === 'Adjust against Udhaar') {
      const orderRef = doc(db, 'orders', returnPayload.orderId);
      const orderSnap = await getDoc(orderRef);
      if (orderSnap.exists()) {
        const prevCredit = Number(orderSnap.data().returnCreditApplied || 0);
        await updateDoc(orderRef, {
          returnCreditApplied: prevCredit + Number(returnPayload.total || 0),
        });
      }
    }

    const [returns, orders, products] = await Promise.all([
      this.getReturns(),
      this.getOrders(),
      this.getProducts(),
    ]);
    return { newReturn, returns, orders, products };
  },

  async deleteReturn(returnId) {
    await deleteDoc(doc(db, 'returns', returnId));
    return this.getReturns();
  },

  async getExpenses() {
    const q = query(collection(db, 'expenses'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  },

  async saveExpense(entry) {
    const entryId = entry.id || `DM-EXP-${Math.floor(1000 + Math.random() * 9000)}`;
    const payload = {
      ...entry,
      id: entryId,
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'expenses', entryId), payload);
    return this.getExpenses();
  },

  async deleteExpense(entryId) {
    await deleteDoc(doc(db, 'expenses', entryId));
    return this.getExpenses();
  },

  async getKarigars() {
    try {
      const snap = await getDocs(collection(db, 'karigars'));
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } catch {
      return [];
    }
  },

  async saveKarigar(karigar) {
    const id = karigar.id || `KAR-${Date.now()}`;
    const payload = {
      ...karigar,
      id,
      createdAt: karigar.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'karigars', id), payload, { merge: true });
    return { saved: payload, karigars: await this.getKarigars() };
  },

  async deleteKarigar(karigarId) {
    await deleteDoc(doc(db, 'karigars', karigarId));
    return this.getKarigars();
  },

  async getKarigarPoints() {
    try {
      const q = query(collection(db, 'karigarPoints'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch {
      return [];
    }
  },

  async saveKarigarPointEntry(entry) {
    const id = entry.id || `KP-${Date.now()}`;
    const payload = {
      ...entry,
      id,
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'karigarPoints', id), payload);
    return this.getKarigarPoints();
  },

  async deleteKarigarPointEntry(entryId) {
    await deleteDoc(doc(db, 'karigarPoints', entryId));
    return this.getKarigarPoints();
  },

  async getKarigarRedemptions() {
    try {
      const q = query(collection(db, 'karigarRedemptions'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch {
      return [];
    }
  },

  async saveKarigarRedemption(redemption) {
    const id = redemption.id || `KR-${Date.now()}`;
    const payload = {
      ...redemption,
      id,
      createdAt: redemption.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'karigarRedemptions', id), payload);
    return this.getKarigarRedemptions();
  },

  async deleteKarigarRedemption(redemptionId) {
    await deleteDoc(doc(db, 'karigarRedemptions', redemptionId));
    return this.getKarigarRedemptions();
  },

  async getLoyaltySettings() {
    try {
      const snap = await getDoc(doc(db, 'settings', 'loyalty'));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  },

  async saveLoyaltySettings(settings) {
    const payload = { ...settings, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, 'settings', 'loyalty'), payload, { merge: true });
    return payload;
  },

  async getMyKarigarRegistration(uid) {
    try {
      const snap = await getDoc(doc(db, 'karigarRegistrations', uid));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  },

  async submitKarigarRegistration(uid, fields) {
    const payload = {
      ...fields,
      uid,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'karigarRegistrations', uid), payload, { merge: true });
    return payload;
  },

  async getAllKarigarRegistrations() {
    try {
      const snap = await getDocs(collection(db, 'karigarRegistrations'));
      return snap.docs.map((d) => ({ ...d.data(), uid: d.id }));
    } catch {
      return [];
    }
  },

  async updateKarigarRegistration(uid, fields) {
    await setDoc(
      doc(db, 'karigarRegistrations', uid),
      { ...fields, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return this.getAllKarigarRegistrations();
  },

  async getMyKarigarPortal(uid) {
    try {
      const snap = await getDoc(doc(db, 'karigarPortal', uid));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  },

  async saveKarigarPortal(uid, portalData) {
    await setDoc(doc(db, 'karigarPortal', uid), {
      ...portalData,
      updatedAt: new Date().toISOString(),
    });
  },

  async getMyKarigarRedeemRequests(uid) {
    try {
      const q = query(
        collection(db, 'karigarRedeemRequests'),
        where('karigarUid', '==', uid)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } catch {
      return [];
    }
  },

  async submitKarigarRedeemRequest(reqPayload) {
    const id = `KREQ-${Date.now()}`;
    const payload = {
      ...reqPayload,
      id,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'karigarRedeemRequests', id), payload);
    return payload;
  },

  async getAllKarigarRedeemRequests() {
    try {
      const q = query(collection(db, 'karigarRedeemRequests'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch {
      return [];
    }
  },

  async updateKarigarRedeemRequest(id, fields) {
    await updateDoc(doc(db, 'karigarRedeemRequests', id), {
      ...fields,
      updatedAt: new Date().toISOString(),
    });
    return this.getAllKarigarRedeemRequests();
  },

  async getOwnerSecuritySettings() {
    const snap = await getDoc(doc(db, 'settings', 'security'));
    return snap.exists() ? snap.data() : null;
  },

  async saveOwnerSecurityPassword(ownerPassword) {
    await setDoc(
      doc(db, 'settings', 'security'),
      { ownerPassword, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  },

  async getAccountingSettings() {
    const snap = await getDoc(doc(db, 'settings', 'accounting'));
    return snap.exists() ? snap.data() : null;
  },

  async saveAccountingSettings(fields) {
    await setDoc(
      doc(db, 'settings', 'accounting'),
      { ...fields, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return fields;
  },

  async getAiSettings() {
    try {
      const snap = await getDoc(doc(db, 'settings', 'ai'));
      return snap.exists() ? snap.data() : { geminiApiKey: '' };
    } catch {
      return { geminiApiKey: '' };
    }
  },

  async saveAiSettings(fields) {
    const payload = { ...fields, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, 'settings', 'ai'), payload, { merge: true });
    return payload;
  },

  async getStorefrontMedia() {
    try {
      const snap = await getDoc(doc(db, 'settings', 'storefront'));
      return snap.exists() ? snap.data() : { categories: {}, subCategories: {} };
    } catch {
      return { categories: {}, subCategories: {} };
    }
  },

  async saveStorefrontMedia(media) {
    await setDoc(
      doc(db, 'settings', 'storefront'),
      { ...media, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return media;
  },

  loadMyOrders() {
    return readStorage(KEYS.MY_ORDERS, []);
  },

  loadLastOrder() {
    return readStorage(KEYS.LAST_ORDER, null);
  },

  clearLastOrder() {
    try {
      localStorage.removeItem(KEYS.LAST_ORDER);
    } catch (err) {
      console.error(err);
    }
  },

  clearLocalCustomerData() {
    try {
      localStorage.removeItem(KEYS.MY_ORDERS);
      localStorage.removeItem(KEYS.CUSTOMER);
      localStorage.removeItem(KEYS.LAST_ORDER);
    } catch (err) {
      console.error(err);
    }
  },

  loadCart() {
    return readStorage(KEYS.CART, []);
  },

  saveCart(cartItems) {
    writeStorage(KEYS.CART, cartItems);
  },

  loadCustomerProfile() {
    return readStorage(KEYS.CUSTOMER, {
      name: '',
      phone: '',
      address: '',
      village: '',
      pincode: '',
    });
  },

  saveCustomerProfile(profile) {
    writeStorage(KEYS.CUSTOMER, profile);
  },
};