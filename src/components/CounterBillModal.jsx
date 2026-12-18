import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

export default function CounterBillModal({
  products,
  orders = [],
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
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [billItems, setBillItems] = useState([]);
  const [activeRowIdx, setActiveRowIdx] = useState(-1);

  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('1 Piece');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  const [discount, setDiscount] = useState('0');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paidMode, setPaidMode] = useState('full');
  const [customPaid, setCustomPaid] = useState('');
  const [status, setStatus] = useState('Delivered');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const searchInputRef = useRef(null);
  const qtyRefs = useRef({});
  const submitRef = useRef(null);

  // Extract past customers for 1-click auto-fill
  const knownCustomers = useMemo(() => {
    const map = {};
    orders.forEach((o) => {
      const c = o.customer;
      if (!c || !c.name || c.name === 'Walk-in Customer') return;
      const digits = String(c.phone || '').replace(/\D/g, '');
      const key = digits.length >= 10 ? digits.slice(-10) : c.name.trim().toLowerCase();
      if (!map[key]) {
        map[key] = {
          name: c.name.trim(),
          phone: digits.length >= 10 ? digits.slice(-10) : '',
          address: c.address || '',
          village: c.village || 'Jojawar',
          pincode: c.pincode || '306022',
        };
      }
    });
    return Object.values(map);
  }, [orders]);

  const matchingCustomers = useMemo(() => {
    const nq = custName.trim().toLowerCase();
    const pq = custPhone.trim();
    if (nq.length < 2 && pq.length < 3) return [];
    return knownCustomers
      .filter((c) => {
        if (nq.length >= 2 && c.name.toLowerCase() === nq && (!pq || c.phone === pq)) {
          return false; // Already filled
        }
        const nMatch = nq.length >= 2 && c.name.toLowerCase().includes(nq);
        const pMatch = pq.length >= 3 && c.phone.includes(pq);
        return nMatch || pMatch;
      })
      .slice(0, 4);
  }, [knownCustomers, custName, custPhone]);

  const pickCustomer = (c) => {
    setCustName(c.name);
    setCustPhone(c.phone);
    setCustAddress(c.address);
    setCustVillage(c.village || 'Jojawar');
    setCustPincode(c.pincode || '306022');
    searchInputRef.current?.focus();
  };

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

  useEffect(() => {
    setHighlightIdx(0);
  }, [itemSearch]);

  const addCatalogItem = (product) => {
    setError('');
    setBillItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.productId === product.id);
      if (existingIndex !== -1) {
        setActiveRowIdx(existingIndex);
        return prev.map((i, idx) =>
          idx === existingIndex ? { ...i, quantity: Number(i.quantity) + 1 } : i
        );
      }
      setActiveRowIdx(prev.length);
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
    setHighlightIdx(0);
    searchInputRef.current?.focus();
  };

  const addCustomItem = () => {
    setError('');
    const priceNum = Number(customPrice);
    const qtyNum = Math.max(1, Number(customQty) || 1);
    if (!customName.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      showToast('Enter custom item name and valid price.');
      return;
    }
    setBillItems((prev) => {
      setActiveRowIdx(prev.length);
      return [
        ...prev,
        {
          productId: `custom-${Date.now()}`,
          name: customName.trim(),
          unit: customUnit.trim() || '1 Unit',
          price: priceNum,
          quantity: qtyNum,
          isCustom: true,
        },
      ];
    });
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    searchInputRef.current?.focus();
  };

  const updateLine = (idx, field, val) => {
    setBillItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const removeLine = (idx) => {
    setBillItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setActiveRowIdx(next.length - 1);
      return next;
    });
  };

  const subtotal = useMemo(
    () =>
      billItems.reduce(
        (sum, i) =>
          sum + Math.max(0, Number(i.price) || 0) * Math.max(1, Number(i.quantity) || 1),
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

  const submitBill = async () => {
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

  submitRef.current = submitBill;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (billItems.length === 0) {
          showToast('Add an item first, then press F2 to change quantity.');
          return;
        }
        const targetIdx =
          activeRowIdx >= 0 && activeRowIdx < billItems.length
            ? activeRowIdx
            : billItems.length - 1;
        setActiveRowIdx(targetIdx);
        const el = qtyRefs.current[targetIdx];
        if (el) {
          el.focus();
          el.select();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [billItems.length, activeRowIdx, showToast]);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (matchingCatalog.length > 0) {
        setHighlightIdx((prev) => (prev + 1) % matchingCatalog.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (matchingCatalog.length > 0) {
        setHighlightIdx((prev) => (prev - 1 + matchingCatalog.length) % matchingCatalog.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matchingCatalog.length > 0) {
        const picked = matchingCatalog[highlightIdx] || matchingCatalog[0];
        addCatalogItem(picked);
      }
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
        padding: '12px',
      }}
      onClick={onClose}
    >
      <div
        className="card-box"
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '94vh',
          overflowY: 'auto',
          padding: '20px',
          boxShadow: 'var(--shadow-lg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '10px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>New Counter Bill (Quick POS)</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px', fontSize: '0.75rem' }}>
              <span className="status-pill status-ok">Enter = Add Highlighted Item</span>
              <span className="status-pill status-ok">↑ / ↓ = Move Selection</span>
              <span className="status-pill status-low">F2 = Edit Last Qty</span>
              <span className="status-pill status-ok">Ctrl + Enter = Save &amp; PDF</span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '12px' }}>
            {error}
          </div>
        )}

        {/* Compact Customer Row + Returning Customer Auto-Fill */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '10px',
            marginBottom: matchingCustomers.length > 0 ? '8px' : '14px',
          }}
        >
          <div className="form-field">
            <label>Customer Name</label>
            <input
              className="input-control"
              placeholder="Walk-in or type regular name"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>WhatsApp / Phone</label>
            <input
              className="input-control"
              type="tel"
              maxLength={10}
              placeholder="10-digit mobile"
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
              placeholder="Counter Sale"
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
            />
          </div>
        </div>

        {matchingCustomers.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '14px' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Returning Customer:
            </span>
            {matchingCustomers.map((c) => (
              <button
                key={`${c.name}-${c.phone}`}
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.78rem', borderColor: 'var(--green)' }}
                onClick={() => pickCustomer(c)}
              >
                {c.name} {c.phone ? `(${c.phone})` : ''} &bull; {c.village}
              </button>
            ))}
          </div>
        )}

        {/* Fast Item Search Box */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            marginBottom: '14px',
          }}
        >
          <label style={{ fontSize: '0.86rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
            Search Inventory (Type item &amp; press Enter to add immediately)
          </label>
          <input
            ref={searchInputRef}
            autoFocus
            className="input-control"
            placeholder="Type product name or SKU (e.g., color, pipe, tank) and press Enter..."
            value={itemSearch}
            onChange={(e) => setItemSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />

          {matchingCatalog.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
              {matchingCatalog.map((p, idx) => {
                const isSelected = idx === highlightIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => addCatalogItem(p)}
                    style={{ fontSize: '0.8rem' }}
                  >
                    {isSelected ? '↵ ' : '+ '}
                    {p.name} ({formatINR(p.price)} | Stock: {p.stock})
                  </button>
                );
              })}
            </div>
          ) : (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '8px' }}>
              No catalog item matched &ldquo;{itemSearch}&rdquo;. Use Custom Item below.
            </p>
          )}
        </div>

        {/* Live Bill Items Table */}
        <div className="table-wrap" style={{ marginBottom: '14px' }}>
          {billItems.length === 0 ? (
            <div style={{ padding: '22px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No items added yet. Search above and press <strong>Enter</strong> to add your first item.
            </div>
          ) : (
            <table className="data-table" style={{ minWidth: '560px' }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Item</th>
                  <th>Rate (₹)</th>
                  <th>Qty (F2)</th>
                  <th>Amount</th>
                  <th>Del</th>
                </tr>
              </thead>
              <tbody>
                {billItems.map((item, idx) => {
                  const isActive = idx === activeRowIdx;
                  return (
                    <tr
                      key={`${item.productId}-${idx}`}
                      onClick={() => setActiveRowIdx(idx)}
                      style={isActive ? { background: 'var(--green-soft)' } : undefined}
                    >
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {item.unit}
                        </div>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          className="input-control"
                          style={{ width: '92px', padding: '6px 8px' }}
                          value={item.price}
                          onChange={(e) => updateLine(idx, 'price', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              searchInputRef.current?.focus();
                            }
                          }}
                        />
                      </td>
                      <td>
                        <input
                          ref={(el) => {
                            qtyRefs.current[idx] = el;
                          }}
                          type="number"
                          min="1"
                          className="input-control"
                          style={{
                            width: '78px',
                            padding: '6px 8px',
                            fontWeight: 700,
                            borderColor: isActive ? 'var(--green)' : undefined,
                          }}
                          value={item.quantity}
                          onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              searchInputRef.current?.focus();
                            }
                          }}
                        />
                      </td>
                      <td>
                        <strong>
                          {formatINR(
                            (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1)
                          )}
                        </strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeLine(idx);
                          }}
                        >
                          X
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Custom / Loose Item Quick Strip */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px 14px',
            marginBottom: '14px',
          }}
        >
          <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
            Add Custom / Loose Item (if not in catalog)
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <input
              className="input-control"
              style={{ flex: '2 1 170px' }}
              placeholder="Item name (e.g., Nails 2 inch)"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomItem();
                }
              }}
            />
            <input
              className="input-control"
              style={{ flex: '1 1 95px' }}
              placeholder="Unit (e.g., 2 kg)"
              value={customUnit}
              onChange={(e) => setCustomUnit(e.target.value)}
            />
            <input
              type="number"
              className="input-control"
              style={{ width: '92px' }}
              placeholder="Rate ₹"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomItem();
                }
              }}
            />
            <input
              type="number"
              min="1"
              className="input-control"
              style={{ width: '68px' }}
              placeholder="Qty"
              value={customQty}
              onChange={(e) => setCustomQty(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomItem();
                }
              }}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={addCustomItem}>
              + Add Custom
            </button>
          </div>
        </div>

        {/* Totals & Payment Controls */}
        <div className="form-grid" style={{ marginBottom: '14px' }}>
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
            <label>Delivery / Loading (₹)</label>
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
              <option value="Delivered">Delivered</option>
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
              placeholder="e.g., Tempo delivery, Balance due on Monday"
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={submitBill}
              disabled={saving}
            >
              {saving ? 'Creating Bill...' : 'Save Bill & Open PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
