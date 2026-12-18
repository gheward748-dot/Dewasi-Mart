import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

export default function CounterBillModal({
  products,
  onClose,
  onCreateBill,
  showToast,
}) {
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custVillage, setCustVillage] = useState('Jojawar');
  const [custPincode, setCustPincode] = useState('306022');

  const [itemSearch, setItemSearch] = useState('');
  const [billItems, setBillItems] = useState([]);

  // Custom item entry
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('1 Piece');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  const [discount, setDiscount] = useState('0');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paidMode, setPaidMode] = useState('full'); // 'full' | 'partial' | 'udhaar'
  const [customPaid, setCustomPaid] = useState('');
  const [status, setStatus] = useState('Delivered');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matchingCatalog = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, itemSearch]);

  const addCatalogItem = (product) => {
    setBillItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          price: Number(product.price),
          quantity: 1,
          isCustom: false,
        },
      ];
    });
    setItemSearch('');
  };

  const addCustomItem = () => {
    const priceNum = Number(customPrice);
    const qtyNum = Math.max(1, Number(customQty) || 1);
    if (!customName.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      showToast('Enter custom item name and valid price.');
      return;
    }
    setBillItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        name: customName.trim(),
        unit: customUnit.trim() || '1 Unit',
        price: priceNum,
        quantity: qtyNum,
        isCustom: true,
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
  };

  const updateLine = (idx, field, val) => {
    setBillItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const removeLine = (idx) => {
    setBillItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const subtotal = useMemo(
    () =>
      billItems.reduce(
        (sum, i) => sum + Math.max(0, Number(i.price) || 0) * Math.max(1, Number(i.quantity) || 1),
        0
      ),
    [billItems]
  );

  const discountNum = Math.max(0, Number(discount) || 0);
  const deliveryNum = Math.max(0, Number(deliveryFee) || 0);
  const total = Math.max(0, subtotal - discountNum + deliveryNum);

  const finalPaidAmount =
    paidMode === 'full'
      ? total
      : paidMode === 'udhaar'
      ? 0
      : Math.max(0, Number(customPaid) || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (billItems.length === 0) {
      setError('Add at least one item to create a bill.');
      return;
    }
    if (total <= 0) {
      setError('Bill total must be greater than ₹0.');
      return;
    }

    setSaving(true);
    try {
      const cleanItems = billItems.map((i) => ({
        productId: i.productId,
        name: i.name,
        unit: i.unit,
        price: Math.max(0, Number(i.price) || 0),
        quantity: Math.max(1, Number(i.quantity) || 1),
      }));

      await onCreateBill(
        {
          customer: {
            name: custName.trim() || 'Walk-in Customer',
            phone: custPhone.trim() || '-',
            address: custAddress.trim() || 'Counter Sale',
            village: custVillage.trim() || 'Jojawar',
            pincode: custPincode.trim() || '306022',
          },
          items: cleanItems,
          subtotal,
          discount: discountNum,
          deliveryFee: deliveryNum,
          total,
          paidAmount: finalPaidAmount,
          paymentMethod: paidMode === 'udhaar' ? 'Udhaar / Credit' : paymentMethod,
          status,
          notes: notes.trim(),
        },
        deductStock
      );
    } catch (err) {
      setError(err.message || 'Could not create counter bill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.55)',
        zIndex: 70,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
      onClick={onClose}
    >
      <div
        className="card-box"
        style={{
          width: '100%',
          maxWidth: '840px',
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '22px',
          boxShadow: 'var(--shadow-lg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.25rem' }}>New In-Shop Counter Bill (POS)</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Create a fast bill for walk-in customers &amp; contractors and download/share PDF
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '14px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Customer Details */}
          <div className="form-grid" style={{ marginBottom: '16px' }}>
            <div className="form-field">
              <label>Customer Name</label>
              <input
                className="input-control"
                placeholder="Walk-in Customer (optional)"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Customer WhatsApp / Phone</label>
              <input
                className="input-control"
                type="tel"
                maxLength={10}
                placeholder="10-digit phone (for WhatsApp PDF)"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Village / Town</label>
              <input
                className="input-control"
                value={custVillage}
                onChange={(e) => setCustVillage(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Address / Landmark</label>
              <input
                className="input-control"
                placeholder="Counter Sale / Mohalla"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
              />
            </div>
          </div>

          {/* Quick Add from Catalog */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: '14px',
              marginBottom: '16px',
            }}
          >
            <label style={{ fontSize: '0.86rem', fontWeight: 700, display: 'block', marginBottom: '8px' }}>
              1. Pick Items from Your Inventory
            </label>
            <input
              className="input-control"
              placeholder="Search item name or SKU to add to bill..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
              {matchingCatalog.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => addCatalogItem(p)}
                  style={{ fontSize: '0.8rem' }}
                >
                  + {p.name} ({formatINR(p.price)} | Stock: {p.stock})
                </button>
              ))}
            </div>

            {/* Or Add Loose/Custom Item */}
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
              <label style={{ fontSize: '0.84rem', fontWeight: 700, display: 'block', marginBottom: '8px' }}>
                2. Or Add Custom / Loose Item (not in catalog)
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <input
                  className="input-control"
                  style={{ flex: '2 1 180px' }}
                  placeholder="Item name (e.g., Nails 2 inch)"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
                <input
                  className="input-control"
                  style={{ flex: '1 1 100px' }}
                  placeholder="Unit (e.g., 2 kg)"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                />
                <input
                  type="number"
                  className="input-control"
                  style={{ width: '95px' }}
                  placeholder="Rate ₹"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                />
                <input
                  type="number"
                  min="1"
                  className="input-control"
                  style={{ width: '70px' }}
                  placeholder="Qty"
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={addCustomItem}>
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Selected Bill Items */}
          {billItems.length > 0 && (
            <div className="table-wrap" style={{ marginBottom: '16px' }}>
              <table className="data-table" style={{ minWidth: '520px' }}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Rate (₹)</th>
                    <th>Qty</th>
                    <th>Amount</th>
                    <th>Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {billItems.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {item.unit}
                        </div>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input-control"
                          style={{ width: '90px', padding: '5px 8px' }}
                          value={item.price}
                          onChange={(e) => updateLine(idx, 'price', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          className="input-control"
                          style={{ width: '70px', padding: '5px 8px' }}
                          value={item.quantity}
                          onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                        />
                      </td>
                      <td>
                        <strong>
                          {formatINR((Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1))}
                        </strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeLine(idx)}
                        >
                          X
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Billing Totals & Payment Options */}
          <div className="form-grid" style={{ marginBottom: '16px' }}>
            <div className="form-field">
              <label>Discount (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Delivery / Loading Charge (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Payment Mode</label>
              <select
                className="select-control"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="Cash">Cash</option>
                <option value="UPI / PhonePe / GPay">UPI / PhonePe / GPay</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Udhaar / Credit">Udhaar / Credit</option>
              </select>
            </div>
            <div className="form-field">
              <label>Bill Status</label>
              <select
                className="select-control"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="Delivered">Delivered (Counter Paid/Handed Over)</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Pending Confirmation">Pending Confirmation</option>
              </select>
            </div>

            <div className="form-field full">
              <label>Payment Received</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${paidMode === 'full' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setPaidMode('full')}
                >
                  Full Paid ({formatINR(total)})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${paidMode === 'partial' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setPaidMode('partial')}
                >
                  Partial Paid
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${paidMode === 'udhaar' ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={() => setPaidMode('udhaar')}
                >
                  Full Udhaar (₹0 Paid)
                </button>
                {paidMode === 'partial' && (
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ width: '140px' }}
                    placeholder="Paid Amount ₹"
                    value={customPaid}
                    onChange={(e) => setCustomPaid(e.target.value)}
                  />
                )}
              </div>
            </div>

            <div className="form-field full">
              <label>Notes (optional)</label>
              <input
                className="input-control"
                placeholder="e.g., Delivered by tractor, Balance due next week"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={deductStock}
                  onChange={(e) => setDeductStock(e.target.checked)}
                />
                Automatically deduct sold quantities from website inventory stock
              </label>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div>
              <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Subtotal: {formatINR(subtotal)}
              </span>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--green-dark)' }}>
                Total Bill: {formatINR(total)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Creating Bill...' : 'Save Bill & Open PDF'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
