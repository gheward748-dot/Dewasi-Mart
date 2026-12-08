import { INITIAL_DEMO_PRODUCTS, INITIAL_DEMO_ORDERS } from '../data/demoData';

const KEYS = {
  PRODUCTS: 'dewasi_mart_products_v1',
  ORDERS: 'dewasi_mart_orders_v1',
  CART: 'dewasi_mart_cart_v1',
  CUSTOMER: 'dewasi_mart_customer_v1',
};

const delay = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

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
    throw new Error('Could not save data locally. Please check browser storage permissions.');
  }
}

export const dataService = {
  async getProducts() {
    await delay(220);
    const stored = readStorage(KEYS.PRODUCTS, null);
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      writeStorage(KEYS.PRODUCTS, INITIAL_DEMO_PRODUCTS);
      return INITIAL_DEMO_PRODUCTS;
    }
    return stored;
  },

  async saveProduct(product) {
    await delay(160);
    const current = readStorage(KEYS.PRODUCTS, INITIAL_DEMO_PRODUCTS);
    const exists = current.some((p) => p.id === product.id);
    const updated = exists
      ? current.map((p) => (p.id === product.id ? product : p))
      : [product, ...current];
    writeStorage(KEYS.PRODUCTS, updated);
    return updated;
  },

  async deleteProduct(productId) {
    await delay(140);
    const current = readStorage(KEYS.PRODUCTS, INITIAL_DEMO_PRODUCTS);
    const updated = current.filter((p) => p.id !== productId);
    writeStorage(KEYS.PRODUCTS, updated);
    return updated;
  },

  async resetDemoCatalog() {
    await delay(160);
    writeStorage(KEYS.PRODUCTS, INITIAL_DEMO_PRODUCTS);
    return INITIAL_DEMO_PRODUCTS;
  },

  async getOrders() {
    await delay(180);
    const stored = readStorage(KEYS.ORDERS, null);
    if (!stored) {
      writeStorage(KEYS.ORDERS, INITIAL_DEMO_ORDERS);
      return INITIAL_DEMO_ORDERS;
    }
    return stored;
  },

  async createOrder(orderPayload) {
    await delay(240);
    const orders = readStorage(KEYS.ORDERS, INITIAL_DEMO_ORDERS);
    const products = readStorage(KEYS.PRODUCTS, INITIAL_DEMO_PRODUCTS);

    const updatedProducts = products.map((prod) => {
      const ordered = orderPayload.items.find((i) => i.productId === prod.id);
      if (!ordered) return prod;
      return {
        ...prod,
        stock: Math.max(0, Number(prod.stock) - Number(ordered.quantity)),
      };
    });

    const newOrder = {
      ...orderPayload,
      id: `DM-ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString(),
    };

    const updatedOrders = [newOrder, ...orders];
    writeStorage(KEYS.PRODUCTS, updatedProducts);
    writeStorage(KEYS.ORDERS, updatedOrders);

    return { newOrder, updatedOrders, updatedProducts };
  },

  async updateOrderStatus(orderId, status) {
    await delay(140);
    const orders = readStorage(KEYS.ORDERS, INITIAL_DEMO_ORDERS);
    const updated = orders.map((o) => (o.id === orderId ? { ...o, status } : o));
    writeStorage(KEYS.ORDERS, updated);
    return updated;
  },

  loadCart() {
    return readStorage(KEYS.CART, []);
  },

  saveCart(cartItems) {
    try {
      localStorage.setItem(KEYS.CART, JSON.stringify(cartItems));
    } catch (err) {
      console.error('Cart save error:', err);
    }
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
    try {
      localStorage.setItem(KEYS.CUSTOMER, JSON.stringify(profile));
    } catch (err) {
      console.error('Profile save error:', err);
    }
  },
};