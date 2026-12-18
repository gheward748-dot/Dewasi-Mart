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

  async deleteProduct(productId) {
    await ensureProductsSeeded();
    await deleteDoc(doc(db, 'products', productId));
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
        const sold = (billPayload.items || [])
          .filter((i) => i.productId === d.id)
          .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
        if (sold > 0) {
          hasStockChanges = true;
          batch.update(doc(db, 'products', d.id), {
            stock: Math.max(0, Number(prod.stock || 0) - sold),
          });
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
