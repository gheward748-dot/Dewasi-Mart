import React, { useMemo, useState } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../services/firebase';
import { CATEGORIES, STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR, useStore } from '../context/StoreContext';

const EMPTY_FORM = {
  id: '',
  sku: '',
  name: '',
  category: CATEGORIES[0].name,
  unit: '',
  price: '',
  mrp: '',
  stock: '',
  badge: '',
  imageUrl: '',
  featured: false,
  bestseller: false,
  description: '',
};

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

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
    adminOrders,
    adminUser,
    authLoading,
    loadAdminOrders,
    saveProductAdmin,
    deleteProductAdmin,
    updateOrderStatusAdmin,
    deleteOrderAdmin,
    resetCatalogAdmin,
    navigate,
    showToast,
  } = useStore();

  const [email, setEmail] = useState('dewasimart@gmail.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState('products');

  // Product & Inventory Filters
  const [prodSearch, setProdSearch] = useState('');
  const [prodCategory, setProdCategory] = useState('All');
  const [prodSort, setProdSort] = useState('name-asc');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'low' | 'out'
  const [customStockInputs, setCustomStockInputs] = useState({});

  // Order Filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');

  // Add/Edit Form
  const [editingForm, setEditingForm] = useState(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => {
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 10).length;
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    const pendingOrders = adminOrders.filter(
      (o) => o.status === 'Pending Confirmation' || o.status === 'WhatsApp Pending'
    ).length;
    const activeOrders = adminOrders.filter((o) => o.status !== 'Cancelled');
    const activeRevenue = activeOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    return {
      totalProducts: products.length,
      lowStock,
      outOfStock,
      pendingOrders,
      totalOrders: adminOrders.length,
      activeRevenue,
    };
  }, [products, adminOrders]);

  const categoryCounts = useMemo(() => {
    const map = {};
    CATEGORIES.forEach((c) => {
      map[c.name] = 0;
    });
    products.forEach((p) => {
      map[p.category] = (map[p.category] || 0) + 1;
    });
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    let list = products.filter((p) => {
      const catMatch = prodCategory === 'All' || p.category === prodCategory;
      const queryMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.unit || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const stockMatch =
        activeTab !== 'inventory' ||
        stockFilter === 'all' ||
        (stockFilter === 'low' && p.stock > 0 && p.stock <= 10) ||
        (stockFilter === 'out' && p.stock <= 0);
      return catMatch && queryMatch && stockMatch;
    });

    if (prodSort === 'name-asc') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (prodSort === 'stock-asc') {
      list = [...list].sort((a, b) => a.stock - b.stock);
    } else if (prodSort === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (prodSort === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, prodSearch, prodCategory, prodSort, stockFilter, activeTab]);

  const filteredInventoryValue = useMemo(
    () =>
      filteredProducts.reduce(
        (sum, p) => sum + (Number(p.price) || 0) * Math.max(0, Number(p.stock) || 0),
        0
      ),
    [filteredProducts]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return adminOrders.filter((o) => {
      const statusMatch = orderStatusFilter === 'All' || o.status === orderStatusFilter;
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

  // Live duplicate detector when adding a new product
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
    setEditingForm({
      ...EMPTY_FORM,
      id: `dm-${Date.now()}`,
      sku: `DM-${Math.floor(100 + Math.random() * 900)}`,
    });
  };

  const handleOpenEdit = (product) => {
    setFormError('');
    setIsNewProduct(false);
    setEditingForm({
      ...EMPTY_FORM,
      ...product,
      imageUrl: product.imageUrl || '',
      price: String(product.price),
      mrp: String(product.mrp),
      stock: String(product.stock),
    });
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
    if (!editingForm.name.trim() || !editingForm.unit.trim()) {
      setFormError('Product name and unit/pack size are required.');
      return;
    }
    const priceNum = Number(editingForm.price);
    const mrpNum = Number(editingForm.mrp) || priceNum;
    const stockNum = Number(editingForm.stock);

    if (Number.isNaN(priceNum) || priceNum <= 0) {
      setFormError('Enter a valid positive INR price.');
      return;
    }
    if (Number.isNaN(stockNum) || stockNum < 0) {
      setFormError('Stock quantity cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      await saveProductAdmin({
        ...editingForm,
        name: editingForm.name.trim(),
        unit: editingForm.unit.trim(),
        imageUrl: editingForm.imageUrl.trim(),
        price: priceNum,
        mrp: Math.max(priceNum, mrpNum),
        stock: stockNum,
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
    if (window.confirm(`Delete "${product.name}" from your live store?`)) {
      deleteProductAdmin(product.id);
    }
  };

  const handleResetCatalog = () => {
    if (
      window.confirm(
        'Are you sure? This will reset the 20 starter items back to their default prices and stock (your custom added items stay).'
      )
    ) {
      resetCatalogAdmin();
    }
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

  const handleDeleteOrder = (order) => {
    if (
      window.confirm(
        `Delete order ${order.id} (${order.customer?.name}, ${formatINR(order.total)})? This cannot be undone.`
      )
    ) {
      deleteOrderAdmin(order.id);
    }
  };

  const handleWhatsAppCustomer = (order) => {
    const cleanPhone = String(order.customer?.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('Customer phone number is invalid.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = [
      `Namaste ${order.customer?.name || ''},`,
      `Update from *DEWASI MART (Jojawar)*:`,
      `Order ID: *${order.id}*`,
      `Total Amount: *${formatINR(order.total)}*`,
      `Status: *${order.status}*`,
      ``,
      `For help, call us on +91 ${STORE_CONTACT_PLACEHOLDERS.phone}. Thank you!`,
    ].join('\n');

    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handlePrintBill = (order) => {
    const win = window.open('', '_blank', 'width=760,height=800');
    if (!win) {
      showToast('Please allow popups to print the bill.');
      return;
    }

    const rowsHtml = (order.items || [])
      .map(
        (item, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(item.name)}<br/><small>${escapeHtml(item.unit)}</small></td>
            <td>${Number(item.quantity)}</td>
            <td>${escapeHtml(formatINR(item.price))}</td>
            <td>${escapeHtml(formatINR(item.price * item.quantity))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bill ${escapeHtml(order.id)} - DEWASI MART</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #1b201d; max-width: 720px; margin: auto; }
          .head { border-bottom: 2px solid #15803d; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; }
          .head h1 { margin: 0; font-size: 22px; color: #15803d; }
          .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 18px; font-size: 13px; background: #f8faf9; padding: 12px; border: 1px solid #e2e8e4; border-radius: 6px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
          th, td { border: 1px solid #d1d9d4; padding: 8px 10px; text-align: left; }
          th { background: #f1f5f2; }
          .totals { text-align: right; font-size: 14px; }
          .totals strong { font-size: 18px; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>DEWASI MART</h1>
            <div style="font-size:12px;color:#5a655f;">${escapeHtml(STORE_CONTACT_PLACEHOLDERS.address)}</div>
            <div style="font-size:12px;color:#5a655f;">Phone / WhatsApp: +91 ${escapeHtml(STORE_CONTACT_PLACEHOLDERS.phone)}</div>
          </div>
          <div style="text-align:right;font-size:13px;">
            <strong>ORDER BILL</strong><br/>
            ID: ${escapeHtml(order.id)}<br/>
            Date: ${escapeHtml(new Date(order.createdAt).toLocaleString('en-IN'))}
          </div>
        </div>

        <div class="meta">
          <div>
            <strong>Customer:</strong> ${escapeHtml(order.customer?.name)}<br/>
            <strong>Phone:</strong> ${escapeHtml(order.customer?.phone)}<br/>
            <strong>Address:</strong> ${escapeHtml(order.customer?.address)}, ${escapeHtml(order.customer?.village)} - ${escapeHtml(order.customer?.pincode)}
          </div>
          <div style="text-align:right;">
            <strong>Mode:</strong> ${escapeHtml(order.paymentMethod)}<br/>
            <strong>Status:</strong> ${escapeHtml(order.status)}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="totals">
          <div>Subtotal: ${escapeHtml(formatINR(order.subtotal))}</div>
          <div>Delivery: ${order.deliveryFee === 0 ? 'FREE' : escapeHtml(formatINR(order.deliveryFee))}</div>
          <div style="margin-top:6px;"><strong>Total Payable: ${escapeHtml(formatINR(order.total))}</strong></div>
        </div>

        <div class="no-print" style="margin-top:24px;text-align:center;">
          <button onclick="window.print()" style="background:#15803d;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:bold;cursor:pointer;">Print Bill</button>
        </div>
      </body>
      </html>
    `);
    win.document.close();
  };

  const handleExportProductsCsv = () => {
    downloadCsv(
      'dewasi-mart-products.csv',
      ['SKU', 'Name', 'Category', 'Unit', 'Selling Price (INR)', 'MRP (INR)', 'Stock'],
      filteredProducts.map((p) => [p.sku, p.name, p.category, p.unit, p.price, p.mrp, p.stock])
    );
    showToast('Downloaded products CSV');
  };

  const handleExportOrdersCsv = () => {
    downloadCsv(
      'dewasi-mart-orders.csv',
      ['Order ID', 'Date', 'Customer Name', 'Phone', 'Village', 'PIN', 'Items', 'Total (INR)', 'Mode', 'Status'],
      filteredOrders.map((o) => [
        o.id,
        new Date(o.createdAt).toLocaleString('en-IN'),
        o.customer?.name,
        o.customer?.phone,
        o.customer?.village,
        o.customer?.pincode,
        (o.items || []).map((i) => `${i.name} x${i.quantity}`).join(' | '),
        o.total,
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

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div
          className="container"
          style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}
        >
          <div>
            <strong style={{ fontSize: '1.1rem' }}>DEWASI MART &mdash; Cloud Admin Console</strong>
            <div style={{ fontSize: '0.78rem', color: '#86efac' }}>
              Connected to Firebase Cloud ({adminUser.email})
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('home')}
            >
              View Storefront
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="container" style={{ paddingBottom: '48px' }}>
        {/* Summary Cards */}
        <div className="admin-stats">
          <div className="stat-card">
            <span>Total Catalog Items</span>
            <strong>{metrics.totalProducts}</strong>
          </div>
          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('inventory');
              setStockFilter('low');
            }}
            title="Click to view low stock items"
          >
            <span>Low / Out of Stock</span>
            <strong style={{ color: metrics.outOfStock > 0 ? 'var(--danger)' : 'var(--text)' }}>
              {metrics.lowStock} / {metrics.outOfStock}
            </strong>
          </div>
          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('orders');
              setOrderStatusFilter('Pending Confirmation');
            }}
            title="Click to view pending orders"
          >
            <span>Pending / Total Orders</span>
            <strong>
              {metrics.pendingOrders} / {metrics.totalOrders}
            </strong>
          </div>
          <div className="stat-card">
            <span>Active Order Value</span>
            <strong>{formatINR(metrics.activeRevenue)}</strong>
          </div>
        </div>

        {/* Main Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'products' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('products')}
            >
              Product Management ({products.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'inventory' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setActiveTab('inventory');
                setStockFilter('all');
              }}
            >
              Inventory Control
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'orders' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setActiveTab('orders');
                loadAdminOrders();
              }}
            >
              Order Management ({adminOrders.length})
            </button>
          </div>

          {activeTab === 'products' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportProductsCsv}>
                Export CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetCatalog}>
                Restore Default Catalog
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenNew}>
                + Add New Product
              </button>
            </div>
          )}

          {activeTab === 'orders' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportOrdersCsv}>
                Export Orders CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={loadAdminOrders}>
                Refresh Orders
              </button>
            </div>
          )}
        </div>

        {/* Add / Edit Product Form */}
        {editingForm && (
          <div className="card-box" style={{ marginBottom: '22px', borderColor: 'var(--green)' }}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: '14px' }}>
              {isNewProduct ? 'Add New Product' : 'Edit Product'}
            </h2>
            {formError && (
              <div className="alert alert-error" style={{ marginBottom: '12px' }}>
                {formError}
              </div>
            )}

            {/* Live Duplicate Checker Warning */}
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
                        <strong>{dup.name}</strong> ({dup.sku}) &bull; {formatINR(dup.price)} &bull; Stock: {dup.stock}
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
                    onChange={(e) => setEditingForm({ ...editingForm, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Pack / Unit *</label>
                  <input
                    className="input-control"
                    placeholder="e.g., 10 Litre Bucket, 1 Piece"
                    value={editingForm.unit}
                    onChange={(e) => setEditingForm({ ...editingForm, unit: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Selling Price (INR) *</label>
                  <input
                    type="number"
                    className="input-control"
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
                  <label>Stock Quantity *</label>
                  <input
                    type="number"
                    className="input-control"
                    value={editingForm.stock}
                    onChange={(e) => setEditingForm({ ...editingForm, stock: e.target.value })}
                  />
                </div>
                <div className="form-field">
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
                    placeholder="Optional: or paste image URL / path (e.g. /images/paint.jpg)"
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

        {/* Search & Category Toolbar (Shared by Product Management & Inventory) */}
        {(activeTab === 'products' || activeTab === 'inventory') && (
          <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <input
                type="text"
                className="input-control"
                style={{ flex: '1 1 240px' }}
                placeholder="Search item by name, SKU, or pack size to check if it exists..."
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
              />

              <select
                className="select-control"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
              >
                <option value="All">All Categories ({products.length})</option>
                {CATEGORIES.map((c) => (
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
                  Stock Value (shown): <strong>{formatINR(filteredInventoryValue)}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {/* TAB 1: Product Management */}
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
                  + Add New Product
                </button>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Photo / SKU</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => (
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
                          {p.featured ? ' • Featured' : ''}
                          {p.bestseller ? ' • Best Seller' : ''}
                        </div>
                      </td>
                      <td>{p.category}</td>
                      <td>
                        <strong>{formatINR(p.price)}</strong>
                        {p.mrp > p.price && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-light)', textDecoration: 'line-through' }}>
                            {formatINR(p.mrp)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`status-pill ${p.stock <= 0 ? 'status-out' : p.stock <= 10 ? 'status-low' : 'status-ok'}`}>
                          {p.stock}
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
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteProduct(p)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 2: Inventory Control */}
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
                    <th>Product</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Current Stock</th>
                    <th>Quick Adjust / Set Exact</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const statusClass =
                      p.stock <= 0 ? 'status-out' : p.stock <= 10 ? 'status-low' : 'status-ok';
                    const statusLabel =
                      p.stock <= 0 ? 'Out of Stock' : p.stock <= 10 ? 'Low Stock' : 'Healthy';
                    return (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            {p.sku} &bull; {p.unit}
                          </div>
                        </td>
                        <td>{p.category}</td>
                        <td>
                          <span className={`status-pill ${statusClass}`}>{statusLabel}</span>
                        </td>
                        <td>
                          <strong>{p.stock}</strong> units
                        </td>
                        <td>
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: Order Management */}
        {activeTab === 'orders' && (
          <>
            <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <input
                  type="text"
                  className="input-control"
                  style={{ flex: '1 1 240px' }}
                  placeholder="Search order by ID, customer name, phone, or village..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                <select
                  className="select-control"
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                >
                  <option value="All">All Order Statuses ({adminOrders.length})</option>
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
                Showing <strong>{filteredOrders.length}</strong> of {adminOrders.length} order(s)
              </div>
            </div>

            <div className="table-wrap">
              {filteredOrders.length === 0 ? (
                <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No matching orders found.
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer &amp; Village</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th>Tools</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.id}</strong>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {new Date(o.createdAt).toLocaleString('en-IN')}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
                            {o.paymentMethod}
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
                          {(o.items || []).map((i) => (
                            <div key={i.productId} style={{ fontSize: '0.8rem' }}>
                              {i.name} &times; {i.quantity}
                            </div>
                          ))}
                        </td>
                        <td>
                          <strong>{formatINR(o.total)}</strong>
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
                              onClick={() => handleWhatsAppCustomer(o)}
                              title="Send order status to customer on WhatsApp"
                            >
                              WhatsApp
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handlePrintBill(o)}
                              title="Print paper bill"
                            >
                              Bill
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteOrder(o)}
                              title="Delete order"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
