import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import {
  buildUpiLink,
  generateQrDataUrl,
  STORE_UPI_ID,
  STORE_UPI_NAME,
} from '../services/upiQr';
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

  // Split Payment State: 'cash' | 'upi' | 'split' | 'udhaar' | 'pending'
  const [payPreset, setPayPreset] = useState('cash');
  const [cashInput, setCashInput] = useState('');
  const [upiInput, setUpiInput] = useState('');

  const [status, setStatus] = useState('Delivered');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Customer Preview Modal (Show Total & QR Before Saving!)
  const [showCustomerPreview, setShowCustomerPreview] = useState(false);
  const [previewQrUrl, setPreviewQrUrl] = useState('');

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

  // Split Cash + UPI calculations
  let cashTendered = 0;
  let upiTendered = 0;
  if (payPreset === 'cash') {
    cashTendered = total;
  } else if (payPreset === 'upi') {
    upiTendered = total;
  } else if (payPreset === 'split') {
    cashTendered = Math.max(0, Number(cashInput) || 0);
    upiTendered = Math.max(0, Number(upiInput) || 0);
  }

  const totalTendered = cashTendered + upiTendered;
  const changeToReturn = payPreset === 'pending' ? 0 : Math.max(0, totalTendered - total);
  const balanceDue = payPreset === 'pending' ? total : Math.max(0, total - totalTendered);

  // Actual money applied into cash drawer vs UPI bank (subtract change returned from cash)
  const netCashApplied = Math.max(0, Math.min(total, cashTendered - changeToReturn));
  const netUpiApplied = Math.max(0, Math.min(total - netCashApplied, upiTendered));
  const totalPaidApplied = netCashApplied + netUpiApplied;

  // Generate QR for Show Total & QR Preview Modal
  useEffect(() => {
    if (!showCustomerPreview || total <= 0) return;
    let active = true;
    const url = buildUpiLink({
      upiId: STORE_UPI_ID,
      name: STORE_UPI_NAME,
      amount: total,
      note: 'DEWASI MART Bill',
    });
    generateQrDataUrl(url, 260).then((img) => {
      if (active) setPreviewQrUrl(img);
    });
    return () => {
      active = false;
    };
  }, [showCustomerPreview, total]);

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

  const submitBill = async (openPdfAfter = true, forcePending = false) => {
    setError('');
    if (billItems.length === 0) {
      setError('Add at least one item to create a bill.');
      return;
    }
    if (total <= 0) {
      setError('Bill total must be greater than ₹0.');
      return;
    }

    const isPending = forcePending || payPreset === 'pending';

    let finalMethod = 'Cash';
    if (isPending) {
      finalMethod = 'Payment Pending';
    } else if (netCashApplied > 0 && netUpiApplied > 0) {
      finalMethod = 'Cash + UPI';
    } else if (netUpiApplied > 0) {
      finalMethod = 'UPI / PhonePe / GPay';
    } else if (netCashApplied === 0) {
      finalMethod = 'Udhaar / Credit';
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
          cashPaid: isPending ? 0 : netCashApplied,
          upiPaid: isPending ? 0 : netUpiApplied,
          paidAmount: isPending ? null : totalPaidApplied,
          paymentMethod: finalMethod,
          status: isPending ? 'Pending Confirmation' : status,
          notes: notes.trim(),
        },
        deductStock,
        openPdfAfter
      );
      setShowCustomerPreview(false);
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
      } else if (e.key === 'F10') {
        e.preventDefault();
        if (total > 0) setShowCustomerPreview((v) => !v);
        else showToast('Add items first to show total & QR.');
      } else if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        custInputRef.current?.focus();
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        notesInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitRef.current?.(true, false);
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
          grid-template-columns: 1fr 370px;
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              if (total > 0) setShowCustomerPreview(true);
              else showToast('Add items first to show total & QR.');
            }}
          >
            Show Total &amp; QR to Customer [F10]
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => searchInputRef.current?.focus()}
          >
            Focus Search
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={onClose}>
            <CloseIcon size={15} /> Exit POS
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" style={{ margin: '10px 12px 0' }}>
          {error}
        </div>
      )}

      <div className="pos-main-grid">
        {/* LEFT COLUMN */}
        <div className="pos-left-col">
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
                No catalog match for &ldquo;{itemSearch}&rdquo;. Use Loose Item below.
              </div>
            )}
          </div>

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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => focusRowInput(qtyRefs)}>
              Qty [F2]
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => focusRowInput(rateRefs)}>
              Rate [F6]
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => focusRowInput(itemDiscRefs)}>
              Item Disc [F7]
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
              Remove [F4]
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
              Discount [F9]
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => custInputRef.current?.focus()}>
              Customer [Alt+C]
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="pos-right-col">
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

            {/* Payment Quick Presets (Cash / UPI / Split / Udhaar / Pending) */}
            <div>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Payment Received (Supports Cash + UPI Split)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'cash' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '6px 4px', fontSize: '0.74rem' }}
                  onClick={() => setPayPreset('cash')}
                >
                  All Cash
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'upi' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '6px 4px', fontSize: '0.74rem' }}
                  onClick={() => setPayPreset('upi')}
                >
                  All UPI
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'split' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '6px 4px', fontSize: '0.74rem' }}
                  onClick={() => {
                    setPayPreset('split');
                    if (!cashInput && !upiInput) {
                      const half = Math.floor(total / 2);
                      setCashInput(String(half));
                      setUpiInput(String(total - half));
                    }
                  }}
                >
                  Cash+UPI
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'udhaar' ? 'btn-danger' : 'btn-secondary'}`}
                  style={{ padding: '6px 4px', fontSize: '0.74rem' }}
                  onClick={() => setPayPreset('udhaar')}
                >
                  Udhaar
                </button>
              </div>
            </div>

            {payPreset === 'split' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div className="form-field">
                  <label style={{ fontSize: '0.75rem' }}>Cash Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ padding: '6px 8px', fontWeight: 700 }}
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
                <div className="form-field">
                  <label style={{ fontSize: '0.75rem' }}>UPI / Bank Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ padding: '6px 8px', fontWeight: 700 }}
                    value={upiInput}
                    onChange={(e) => setUpiInput(e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
                fontWeight: 700,
                padding: '6px 8px',
                borderRadius: '6px',
                background: balanceDue > 0 ? 'var(--danger-soft)' : 'var(--surface)',
                color: balanceDue > 0 ? 'var(--danger)' : 'var(--text)',
              }}
            >
              <span>
                {payPreset === 'pending'
                  ? 'Status: Unpaid (Will ask later)'
                  : balanceDue > 0
                  ? 'Balance Due (Udhaar):'
                  : 'Change to Return:'}
              </span>
              {payPreset !== 'pending' && (
                <span>{formatINR(balanceDue > 0 ? balanceDue : changeToReturn)}</span>
              )}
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
              style={{ padding: '11px' }}
              disabled={saving}
              onClick={() => submitBill(true, false)}
            >
              {saving ? 'Saving...' : 'Save & Open PDF Bill [Ctrl+Enter]'}
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={saving}
                onClick={() => submitBill(true, true)}
                title="Customer wants to see bill first before deciding Cash/UPI/Udhaar"
              >
                Save as Unpaid Bill
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={saving}
                onClick={() => submitBill(false, false)}
              >
                Save Only (Next)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Screen Preview Modal (Show Total & QR BEFORE Saving!) */}
      {showCustomerPreview && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(16, 24, 20, 0.7)',
            zIndex: 96,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setShowCustomerPreview(false)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '520px', textAlign: 'center', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontSize: '1.3rem', color: 'var(--green-dark)', marginBottom: '4px' }}>
              DEWASI MART &mdash; Bill Preview
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
              {custName ? `Customer: ${custName}` : 'Customer Bill Summary'} ({billItems.length} items, Qty: {totalQty})
            </p>

            <div
              style={{
                maxHeight: '160px',
                overflowY: 'auto',
                textAlign: 'left',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '0.84rem',
                marginBottom: '12px',
              }}
            >
              {billItems.map((i, idx) => {
                const amt = Math.max(
                  0,
                  (Number(i.price) || 0) * Math.max(1, Number(i.quantity) || 1) -
                    (Number(i.itemDiscount) || 0)
                );
                return (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                    <span>{i.name} &times; {i.quantity}</span>
                    <strong>{formatINR(amt)}</strong>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                fontSize: '1.8rem',
                fontWeight: 800,
                color: 'var(--green-dark)',
                marginBottom: '10px',
              }}
            >
              Total Payable: {formatINR(total)}
            </div>

            {previewQrUrl && (
              <div style={{ marginBottom: '14px' }}>
                <img
                  src={previewQrUrl}
                  alt="UPI QR"
                  style={{
                    width: '190px',
                    height: '190px',
                    border: '1px solid var(--green-border)',
                    borderRadius: '10px',
                    padding: '6px',
                    background: '#fff',
                  }}
                />
                <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '4px' }}>
                  Scan to Pay Exact {formatINR(total)} &bull; {STORE_UPI_ID}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => setShowCustomerPreview(false)}
              >
                Back to Enter Cash / UPI Received
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => submitBill(true, true)}
              >
                Print Unpaid Bill First
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
