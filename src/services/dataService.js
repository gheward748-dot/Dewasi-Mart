import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { INITIAL_DEMO_PRODUCTS } from '../data/demoData';

const KEYS = {
  CART: 'dewasi_mart_cart_v1',
  CUSTOMER: 'dewasi_mart_customer_v1',
  MY_ORDERS: 'dewasi_mart_my_orders_v1',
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

  async createOrder(orderPayload) {
    const orderId = `DM-ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder = {
      ...orderPayload,
      id: orderId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'orders', orderId), newOrder);

    const myOrders = readStorage(KEYS.MY_ORDERS, []);
    writeStorage(KEYS.MY_ORDERS, [newOrder, ...myOrders]);

    return { newOrder };
  },

  async updateOrderStatus(orderId, status) {
    await updateDoc(doc(db, 'orders', orderId), { status });
    return this.getOrders();
  },

  loadMyOrders() {
    return readStorage(KEYS.MY_ORDERS, []);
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
