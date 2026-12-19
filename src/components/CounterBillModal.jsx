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
  const [customCost, setCustomCost] = useState('');
  const [customQty, setCustomQty] = useState('1');

  const [billDiscount, setBillDiscount] = useState('0');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [receivedInput, setReceivedInput] = useState('');
  const [receivedTouched, setReceivedTouched] = useState(false);
  const [status, setStatus] = useState('Delivered');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const searchInputRef = useRef(null);
  const custInputRef = useRef(null);
  const deliveryInputRef = useRef(null);
  const billDiscInputRef = useRef(null);
  const notesInputRef = useRef(null);
  const qtyRefs = useRef({});
  const rateRefs = useRef({});
  const itemDiscRefs = useRef({});
  const submitRef = useRef(null);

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
          return false;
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
          sku: product.sku || '',
          name: product.name,
          unit: product.unit,
          price: Number(product.price),
          costPrice: Number(product.purchasePrice || 0),
          itemDiscount: 0,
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
    const costNum = Math.max(0, Number(customCost) || 0);
    const qtyNum = Math.max(1, Number(customQty) || 1);
    if (!customName.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      showToast('Enter custom item name and valid selling rate.');
      return;
    }
    setBillItems((prev) => {
      setActiveRowIdx(prev.length);
      return [
        ...prev,
        {
          productId: `custom-${Date.now()}`,
          sku: 'CUSTOM',
          name: customName.trim(),
          unit: customUnit.trim() || '1 Unit',
          price: priceNum,
          costPrice: costNum,
          itemDiscount: 0,
          quantity: qtyNum,
          isCustom: true,
        },
      ];
    });
    setCustomName('');
    setCustomPrice('');
    setCustomCost('');
    setCustomQty('1');
    searchInputRef.current?.focus();
  };

  const updateLine = (idx, field, val) => {
    setBillItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const removeLine = (idx) => {
    if (idx < 0 || idx >= billItems.length) return;
    setBillItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setActiveRowIdx(next.length > 0 ? Math.min(idx, next.length - 1) : -1);
      return next;
    });
    searchInputRef.current?.focus();
  };

  const totalQty = useMemo(
    () => billItems.reduce((s, i) => s + Math.max(1, Number(i.quantity) || 1), 0),
    [billItems]
  );

  const rawItemsSubtotal = useMemo(
    () =>
      billItems.reduce(
        (sum, i) =>
          sum + Math.max(0, Number(i.price) || 0) * Math.max(1, Number(i.quantity) || 1),
        0
      ),
    [billItems]
  );

  const totalItemDiscount = useMemo(
    () => billItems.reduce((sum, i) => sum + Math.max(0, Number(i.itemDiscount) || 0), 0),
    [billItems]
  );

  const subtotalAfterItemDisc = Math.max(0, rawItemsSubtotal - totalItemDiscount);
  const billDiscountNum = Math.max(0, Number(billDiscount) || 0);
  const totalDiscount = totalItemDiscount + billDiscountNum;
  const deliveryNum = Math.max(0, Number(deliveryFee) || 0);
  const total = Math.max(0, subtotalAfterItemDisc - billDiscountNum + deliveryNum);

  const receivedNum =
    paymentMethod === 'Udhaar / Credit'
      ? receivedTouched
        ? Math.max(0, Number(receivedInput) || 0)
        : 0
      : receivedTouched
      ? Math.max(0, Number(receivedInput) || 0)
      : total;

  const changeToReturn = Math.max(0, receivedNum - total);
  const balanceDue = Math.max(0, total - receivedNum);
  const paidAppliedToBill = Math.min(total, receivedNum);

  const focusRowInput = (mapRef) => {
    if (billItems.length === 0) {
      showToast('Add an item first.');
      return;
    }
    const targetIdx =
      activeRowIdx >= 0 && activeRowIdx < billItems.length
        ? activeRowIdx
        : billItems.length - 1;
    setActiveRowIdx(targetIdx);
    const el = mapRef.current[targetIdx];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const submitBill = async (openPdfAfter = true) => {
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
      const cleanItems = billItems.map((i) => {
        const qty = Math.max(1, Number(i.quantity) || 1);
        const rawRate = Math.max(0, Number(i.price) || 0);
        const itemDisc = Math.max(0, Number(i.itemDiscount) || 0);
        const effectiveUnitRate = Math.max(0, rawRate - itemDisc / qty);
        return {
          productId: i.productId,
          name: i.name,
          unit: i.unit,
          price: Math.round(effectiveUnitRate * 100) / 100,
          originalRate: rawRate,
          itemDiscount: itemDisc,
          costPrice: Math.max(0, Number(i.costPrice) || 0),
          quantity: qty,
        };
      });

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
          subtotal: subtotalAfterItemDisc,
          discount: billDiscountNum,
          itemDiscountTotal: totalItemDiscount,
          deliveryFee: deliveryNum,
          total,
          paidAmount: paidAppliedToBill,
          paymentMethod:
            balanceDue > 0 && paidAppliedToBill === 0 ? 'Udhaar / Credit' : paymentMethod,
          status,
          notes: notes.trim(),
        },
        deductStock,
        openPdfAfter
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
        focusRowInput(qtyRefs);
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (billItems.length > 0) {
          const targetIdx =
            activeRowIdx >= 0 && activeRowIdx < billItems.length
              ? activeRowIdx
              : billItems.length - 1;
          removeLine(targetIdx);
        }
      } else if (e.key === 'F6') {
        e.preventDefault();
        focusRowInput(rateRefs);
      } else if (e.key === 'F7') {
        e.preventDefault();
        focusRowInput(itemDiscRefs);
      } else if (e.key === 'F8') {
        e.preventDefault();
        deliveryInputRef.current?.focus();
        deliveryInputRef.current?.select();
      } else if (e.key === 'F9') {
        e.preventDefault();
        billDiscInputRef.current?.focus();
        billDiscInputRef.current?.select();
      } else if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        custInputRef.current?.focus();
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        notesInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitRef.current?.(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
        zIndex: 90,
        background: '#f1f5f2',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <style>{`
        .pos-main-grid {
          flex: 1;
          min-height: 0;
          display: grid;
          grid-template-columns: 1fr 350px;
          gap: 12px;
          padding: 12px;
        }
        .pos-left-col {
          display: flex;
          flex-direction: column;
          min-height: 0;
          gap: 10px;
        }
        .pos-right-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
          overflow-y: auto;
        }
        @media (max-width: 960px) {
          .pos-main-grid {
            grid-template-columns: 1fr;
            overflow-y: auto;
          }
          .pos-left-col, .pos-right-col {
            overflow: visible;
          }
        }
      `}</style>

      {/* Top Full-Screen POS Header */}
      <header
        style={{
          background: '#141816',
          color: '#ffffff',
          padding: '10px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <strong style={{ fontSize: '1.05rem', color: '#86efac' }}>
            DEWASI MART &mdash; Counter POS
          </strong>
          <span style={{ fontSize: '0.78rem', color: '#cbd5cf' }}>
            {new Date().toLocaleDateString('en-IN')}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => searchInputRef.current?.focus()}
          >
            Focus Search
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={onClose}
          >
            <CloseIcon size={15} /> Exit POS
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" style={{ margin: '10px 12px 0' }}>
          {error}
        </div>
      )}

      {/* Main 2-Column POS Body */}
      <div className="pos-main-grid">
        {/* LEFT COLUMN: Search + Items Table + Custom Item + Shortcuts */}
        <div className="pos-left-col">
          {/* Search Bar */}
          <div className="card-box" style={{ padding: '12px' }}>
            <input
              ref={searchInputRef}
              autoFocus
              className="input-control"
              style={{ fontSize: '0.96rem', padding: '11px 14px', borderColor: 'var(--green)' }}
              placeholder="Scan or search item by name or SKU and press Enter..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
            {matchingCatalog.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                {matchingCatalog.map((p, idx) => {
                  const isSelected = idx === highlightIdx;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => addCatalogItem(p)}
                      style={{ fontSize: '0.78rem' }}
                    >
                      {isSelected ? '↵ ' : '+ '}
                      {p.name} ({formatINR(p.price)} | Stock: {p.stock})
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                No catalog match for &ldquo;{itemSearch}&rdquo;. Use Custom Item below.
              </div>
            )}
          </div>

          {/* Scrollable Item Table */}
          <div
            className="table-wrap"
            style={{ flex: 1, minHeight: '220px', overflowY: 'auto', background: '#ffffff' }}
          >
            {billItems.length === 0 ? (
              <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <strong style={{ display: 'block', marginBottom: '4px' }}>Ready for Billing</strong>
                Search above and press <strong>Enter</strong> to add your first item.
              </div>
            ) : (
              <table className="data-table" style={{ minWidth: '640px' }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Item Name</th>
                    <th>Qty [F2]</th>
                    <th>Unit</th>
                    <th>Rate ₹ [F6]</th>
                    <th>Disc ₹ [F7]</th>
                    <th>Amount</th>
                    <th>Del [F4]</th>
                  </tr>
                </thead>
                <tbody>
                  {billItems.map((item, idx) => {
                    const isActive = idx === activeRowIdx;
                    const lineAmt = Math.max(
                      0,
                      (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1) -
                        (Number(item.itemDiscount) || 0)
                    );
                    return (
                      <tr
                        key={`${item.productId}-${idx}`}
                        onClick={() => setActiveRowIdx(idx)}
                        style={isActive ? { background: 'var(--green-soft)' } : undefined}
                      >
                        <td>{idx + 1}</td>
                        <td>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                            {item.sku}
                          </div>
                        </td>
                        <td>
                          <input
                            ref={(el) => {
                              qtyRefs.current[idx] = el;
                            }}
                            type="number"
                            min="1"
                            className="input-control"
                            style={{ width: '70px', padding: '5px 7px', fontWeight: 700 }}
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
                        <td>{item.unit}</td>
                        <td>
                          <input
                            ref={(el) => {
                              rateRefs.current[idx] = el;
                            }}
                            type="number"
                            min="0"
                            className="input-control"
                            style={{ width: '88px', padding: '5px 7px' }}
                            value={item.price}
                            onChange={(e) => updateLine(idx, 'price', e.target.value)}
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
                          <input
                            ref={(el) => {
                              itemDiscRefs.current[idx] = el;
                            }}
                            type="number"
                            min="0"
                            className="input-control"
                            style={{ width: '74px', padding: '5px 7px' }}
                            value={item.itemDiscount}
                            onChange={(e) => updateLine(idx, 'itemDiscount', e.target.value)}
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
                          <strong>{formatINR(lineAmt)}</strong>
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

          {/* Add Loose / Custom Item Bar */}
          <div className="card-box" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                Loose Item:
              </span>
              <input
                className="input-control"
                style={{ flex: '2 1 150px', padding: '6px 9px', fontSize: '0.84rem' }}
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
                style={{ width: '84px', padding: '6px 9px', fontSize: '0.84rem' }}
                placeholder="Unit"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
              />
              <input
                type="number"
                className="input-control"
                style={{ width: '84px', padding: '6px 9px', fontSize: '0.84rem' }}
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
                className="input-control"
                style={{ width: '80px', padding: '6px 9px', fontSize: '0.84rem' }}
                placeholder="Cost ₹"
                value={customCost}
                onChange={(e) => setCustomCost(e.target.value)}
              />
              <input
                type="number"
                min="1"
                className="input-control"
                style={{ width: '62px', padding: '6px 9px', fontSize: '0.84rem' }}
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
                + Add
              </button>
            </div>
          </div>

          {/* Vyapar-Style Shortcut Action Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => focusRowInput(qtyRefs)}
            >
              Change Qty [F2]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => focusRowInput(rateRefs)}
            >
              Change Rate [F6]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => focusRowInput(itemDiscRefs)}
            >
              Item Discount [F7]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (billItems.length > 0) {
                  const idx =
                    activeRowIdx >= 0 && activeRowIdx < billItems.length
                      ? activeRowIdx
                      : billItems.length - 1;
                  removeLine(idx);
                }
              }}
            >
              Remove Item [F4]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                deliveryInputRef.current?.focus();
                deliveryInputRef.current?.select();
              }}
            >
              Delivery [F8]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                billDiscInputRef.current?.focus();
                billDiscInputRef.current?.select();
              }}
            >
              Bill Discount [F9]
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => custInputRef.current?.focus()}
            >
              Customer [Alt+C]
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Customer + Payment + Summary + Save */}
        <div className="pos-right-col">
          {/* Customer Box */}
          <div className="card-box" style={{ padding: '14px' }}>
            <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: '8px' }}>
              Customer Details [Alt+C]
            </strong>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                ref={custInputRef}
                className="input-control"
                style={{ padding: '7px 10px', fontSize: '0.86rem' }}
                placeholder="Customer Name (Walk-in)"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
              />
              <input
                className="input-control"
                type="tel"
                maxLength={10}
                style={{ padding: '7px 10px', fontSize: '0.86rem' }}
                placeholder="10-digit WhatsApp / Phone"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input
                  className="input-control"
                  style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                  placeholder="Village"
                  value={custVillage}
                  onChange={(e) => setCustVillage(e.target.value)}
                />
                <input
                  className="input-control"
                  style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                  placeholder="Address"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                />
              </div>

              {matchingCustomers.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '2px' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--green-dark)', fontWeight: 700 }}>
                    Tap Returning Customer:
                  </span>
                  {matchingCustomers.map((c) => (
                    <button
                      key={`${c.name}-${c.phone}`}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ justifyContent: 'flex-start', fontSize: '0.78rem', padding: '5px 8px' }}
                      onClick={() => pickCustomer(c)}
                    >
                      {c.name} ({c.phone || c.village})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bill Summary & Payment Box */}
          <div className="card-box" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              <span>Items: {billItems.length} | Qty: {totalQty}</span>
              <span>Subtotal: {formatINR(rawItemsSubtotal)}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="form-field">
                <label style={{ fontSize: '0.76rem' }}>Bill Discount ₹ [F9]</label>
                <input
                  ref={billDiscInputRef}
                  type="number"
                  min="0"
                  className="input-control"
                  style={{ padding: '6px 8px' }}
                  value={billDiscount}
                  onChange={(e) => setBillDiscount(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
              </div>
              <div className="form-field">
                <label style={{ fontSize: '0.76rem' }}>Delivery ₹ [F8]</label>
                <input
                  ref={deliveryInputRef}
                  type="number"
                  min="0"
                  className="input-control"
                  style={{ padding: '6px 8px' }}
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
              </div>
            </div>

            <div
              style={{
                background: 'var(--green-soft)',
                border: '1px solid var(--green-border)',
                borderRadius: '8px',
                padding: '10px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong style={{ fontSize: '0.9rem', color: 'var(--green-dark)' }}>TOTAL</strong>
                {totalDiscount > 0 && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--green-dark)' }}>
                    Total Disc: -{formatINR(totalDiscount)}
                  </div>
                )}
              </div>
              <strong style={{ fontSize: '1.45rem', color: 'var(--green-dark)' }}>
                {formatINR(total)}
              </strong>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div className="form-field">
                <label style={{ fontSize: '0.76rem' }}>Payment Mode</label>
                <select
                  className="select-control"
                  style={{ padding: '6px 8px', fontSize: '0.84rem' }}
                  value={paymentMethod}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentMethod(val);
                    if (val === 'Udhaar / Credit') {
                      setReceivedTouched(true);
                      setReceivedInput('0');
                    } else {
                      setReceivedTouched(false);
                      setReceivedInput('');
                    }
                  }}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI / PhonePe / GPay">UPI / PhonePe / GPay</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Udhaar / Credit">Udhaar / Credit</option>
                </select>
              </div>
              <div className="form-field">
                <label style={{ fontSize: '0.76rem' }}>Amount Received (₹)</label>
                <input
                  type="number"
                  min="0"
                  className="input-control"
                  style={{ padding: '6px 8px', fontWeight: 700 }}
                  placeholder={String(total)}
                  value={receivedTouched ? receivedInput : String(total)}
                  onChange={(e) => {
                    setReceivedTouched(true);
                    setReceivedInput(e.target.value);
                  }}
                  onFocus={(e) => e.target.select()}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, fontSize: '0.76rem' }}
                onClick={() => {
                  setReceivedTouched(false);
                  setReceivedInput('');
                  if (paymentMethod === 'Udhaar / Credit') setPaymentMethod('Cash');
                }}
              >
                Full Paid
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                style={{ flex: 1, fontSize: '0.76rem' }}
                onClick={() => {
                  setPaymentMethod('Udhaar / Credit');
                  setReceivedTouched(true);
                  setReceivedInput('0');
                }}
              >
                Full Udhaar (₹0)
              </button>
            </div>

            {/* Change to Return OR Udhaar Due Indicator */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.86rem',
                fontWeight: 700,
                padding: '6px 8px',
                borderRadius: '6px',
                background: balanceDue > 0 ? 'var(--danger-soft)' : 'var(--surface)',
                color: balanceDue > 0 ? 'var(--danger)' : 'var(--text)',
              }}
            >
              <span>{balanceDue > 0 ? 'Balance Due (Udhaar):' : 'Change to Return:'}</span>
              <span>{formatINR(balanceDue > 0 ? balanceDue : changeToReturn)}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <select
                className="select-control"
                style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="Delivered">Delivered</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Pending Confirmation">Pending</option>
              </select>
              <input
                ref={notesInputRef}
                className="input-control"
                style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                placeholder="Remarks [Alt+R]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
              />
              Deduct sold stock from inventory
            </label>

            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ padding: '12px' }}
              disabled={saving}
              onClick={() => submitBill(true)}
            >
              {saving ? 'Saving Bill...' : 'Save & Open PDF Bill [Ctrl+Enter]'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm btn-full"
              disabled={saving}
              onClick={() => submitBill(false)}
            >
              Save Bill Only (Start Next)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
