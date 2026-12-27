import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import {
  buildUpiLink,
  generateQrDataUrl,
  STORE_UPI_ID,
  STORE_UPI_NAME,
} from '../services/upiQr';
import { aiService } from '../services/aiService';
import { CloseIcon } from './Icons';
import VoiceInputButton from './VoiceInputButton';

export default function CounterBillModal({
  products,
  orders = [],
  karigars = [],
  aiSettings = {},
  onOpenAiSettings,
  onQuickAddKarigar,
  onClose,
  onCreateBill,
  showToast,
}) {
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custVillage, setCustVillage] = useState('Jojawar');
  const [custPincode, setCustPincode] = useState('306022');

  const [selectedKarigarId, setSelectedKarigarId] = useState('');
  const [showQuickKarigar, setShowQuickKarigar] = useState(false);
  const [qkName, setQkName] = useState('');
  const [qkPhone, setQkPhone] = useState('');
  const [qkTrade, setQkTrade] = useState('Painter');
  const [savingQk, setSavingQk] = useState(false);

  const [itemSearch, setItemSearch] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [billItems, setBillItems] = useState([]);
  const [activeRowIdx, setActiveRowIdx] = useState(-1);
  const [voiceBusy, setVoiceBusy] = useState(false);

  const [billDiscount, setBillDiscount] = useState('0');
  const [deliveryFee, setDeliveryFee] = useState('0');

  const [payPreset, setPayPreset] = useState('cash');
  const [cashInput, setCashInput] = useState('');
  const [upiInput, setUpiInput] = useState('');

  const [status, setStatus] = useState('Delivered');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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

  const handleQuickAddKarigar = async () => {
    if (!qkName.trim()) {
      showToast('Enter painter or plumber name.');
      return;
    }
    if (!onQuickAddKarigar) return;
    setSavingQk(true);
    try {
      const saved = await onQuickAddKarigar({
        name: qkName.trim(),
        phone: qkPhone.trim(),
        trade: qkTrade,
        notes: '',
      });
      if (saved?.id) {
        setSelectedKarigarId(saved.id);
      }
      setQkName('');
      setQkPhone('');
      setShowQuickKarigar(false);
    } finally {
      setSavingQk(false);
    }
  };

  const matchingCatalog = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return [];
    const matched = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (Array.isArray(p.variants) &&
          p.variants.some((v) => (v.unit || '').toLowerCase().includes(q)))
    );

    const expanded = [];
    matched.forEach((p) => {
      const variants = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.unit && Number(v.price) > 0)
        : [];
      if (variants.length > 0) {
        variants.forEach((v) => {
          expanded.push({
            ...p,
            _variant: v,
            _optionKey: `${p.id}__${v.id}`,
            _displayUnit: v.unit,
            _displayPrice: Number(v.price),
            _displayCost: Number(v.purchasePrice || p.purchasePrice || 0),
            _displayStock: Number(v.stock ?? p.stock ?? 0),
          });
        });
      } else {
        expanded.push({
          ...p,
          _variant: null,
          _optionKey: p.id,
          _displayUnit: p.unit,
          _displayPrice: Number(p.price),
          _displayCost: Number(p.purchasePrice || 0),
          _displayStock: Number(p.stock || 0),
        });
      }
    });

    return expanded.slice(0, 12);
  }, [products, itemSearch]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [itemSearch]);

  const addCatalogItem = (entry) => {
    setError('');
    const variant = entry._variant || null;
    const normVarId = variant ? variant.id : null;
    const availableVariants = Array.isArray(entry.variants)
      ? entry.variants.filter((v) => v && v.unit && Number(v.price) > 0)
      : [];

    setBillItems((prev) => {
      const existingIndex = prev.findIndex(
        (i) => i.productId === entry.id && (i.variantId || null) === normVarId
      );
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
          productId: entry.id,
          variantId: normVarId,
          availableVariants,
          sku: entry.sku || '',
          name: entry.name,
          category: entry.category || '',
          gstRate: entry.gstRate ?? null,
          unit: entry._displayUnit || entry.unit,
          price: Number(entry._displayPrice ?? entry.price),
          costPrice: Number(entry._displayCost ?? entry.purchasePrice ?? 0),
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

  const applyAiExtractedItems = (parsed) => {
    setError('');
    const extracted = Array.isArray(parsed?.items) ? parsed.items : [];
    if (extracted.length === 0) {
      showToast(
        parsed?.transcript
          ? `Heard "${parsed.transcript}" — no items detected. Try again.`
          : 'Could not detect items from speech.'
      );
      return;
    }

    setBillItems((prev) => {
      const next = [...prev];
      extracted.forEach((ex, iIdx) => {
        const qty = Math.max(1, Number(ex.quantity) || 1);
        let prod = ex.productId ? products.find((p) => p.id === ex.productId) : null;

        if (!prod && ex.spokenName) {
          const sq = ex.spokenName.toLowerCase();
          prod = products.find((p) => p.name.toLowerCase().includes(sq)) || null;
        }

        if (prod) {
          const variants = Array.isArray(prod.variants)
            ? prod.variants.filter((v) => v && v.unit && Number(v.price) > 0)
            : [];
          let chosenVar = ex.variantId
            ? variants.find((v) => v.id === ex.variantId) || null
            : null;
          if (!chosenVar && variants.length > 0 && ex.unit) {
            const uq = ex.unit.toLowerCase().replace(/\s+/g, '');
            chosenVar =
              variants.find((v) =>
                v.unit.toLowerCase().replace(/\s+/g, '').includes(uq)
              ) || variants[0];
          }
          const normVarId = chosenVar ? chosenVar.id : null;
          const existingIdx = next.findIndex(
            (row) => row.productId === prod.id && (row.variantId || null) === normVarId
          );
          if (existingIdx !== -1) {
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: Number(next[existingIdx].quantity) + qty,
            };
          } else {
            next.push({
              productId: prod.id,
              variantId: normVarId,
              availableVariants: variants,
              sku: prod.sku || '',
              name: prod.name,
              category: prod.category || '',
              gstRate: prod.gstRate ?? null,
              unit: chosenVar ? chosenVar.unit : prod.unit,
              price:
                Number(ex.rate) > 0
                  ? Number(ex.rate)
                  : Number(chosenVar?.price ?? prod.price),
              costPrice: Number(chosenVar?.purchasePrice || prod.purchasePrice || 0),
              itemDiscount: 0,
              quantity: qty,
              isCustom: false,
            });
          }
        } else {
          next.push({
            productId: `custom-ai-${Date.now()}-${iIdx}`,
            variantId: null,
            availableVariants: [],
            sku: 'CUSTOM',
            name: ex.spokenName || 'Spoken Item',
            category: '',
            gstRate: null,
            unit: ex.unit || '1 Piece',
            price: Number(ex.rate) > 0 ? Number(ex.rate) : '',
            costPrice: 0,
            itemDiscount: 0,
            quantity: qty,
            isCustom: true,
          });
        }
      });
      setActiveRowIdx(next.length - 1);
      return next;
    });

    showToast(
      `AI added ${extracted.length} item(s)${
        parsed?.transcript ? `: "${parsed.transcript}"` : '!'
      }`
    );
  };

  const handleVoiceInput = async ({ audioBlob, textPrompt }) => {
    if (!aiSettings?.geminiApiKey) {
      showToast('Add your Gemini API Key in AI Settings first.');
      onOpenAiSettings?.();
      return;
    }
    setVoiceBusy(true);
    setError('');
    try {
      const parsed = await aiService.parseVoiceItems({
        apiKey: aiSettings.geminiApiKey,
        audioBlob,
        textPrompt,
        products,
        mode: 'pos',
      });
      applyAiExtractedItems(parsed);
    } catch (err) {
      setError(err.message || 'Voice AI failed.');
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleChangeLineVariant = (idx, nextVariantId) => {
    setBillItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const chosen = (item.availableVariants || []).find((v) => v.id === nextVariantId);
        if (!chosen) return item;
        return {
          ...item,
          variantId: chosen.id,
          unit: chosen.unit,
          price: Number(chosen.price),
          costPrice: Number(chosen.purchasePrice || item.costPrice || 0),
        };
      })
    );
  };

  const addQuickCustomItem = (rawName) => {
    const cleanName = rawName.trim();
    if (!cleanName) return;
    setError('');
    const newIdx = billItems.length;
    setBillItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        variantId: null,
        availableVariants: [],
        sku: 'CUSTOM',
        name: cleanName,
        category: '',
        gstRate: null,
        unit: '1 Piece',
        price: '',
        costPrice: 0,
        itemDiscount: 0,
        quantity: 1,
        isCustom: true,
      },
    ]);
    setActiveRowIdx(newIdx);
    setItemSearch('');
    setHighlightIdx(0);
    setTimeout(() => {
      const rateEl = rateRefs.current[newIdx];
      if (rateEl) {
        rateEl.focus();
        rateEl.select();
      }
    }, 30);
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

  const netCashApplied = Math.max(0, Math.min(total, cashTendered - changeToReturn));
  const netUpiApplied = Math.max(0, Math.min(total - netCashApplied, upiTendered));
  const totalPaidApplied = netCashApplied + netUpiApplied;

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
    const missingRateIdx = billItems.findIndex((i) => i.price === '' || Number(i.price) <= 0);
    if (missingRateIdx !== -1) {
      setError(`Please enter a selling rate (₹) for "${billItems[missingRateIdx].name}".`);
      setActiveRowIdx(missingRateIdx);
      setTimeout(() => rateRefs.current[missingRateIdx]?.focus(), 30);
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
          ...(i.variantId ? { variantId: i.variantId } : {}),
          ...(i.category ? { category: i.category } : {}),
          ...(i.gstRate !== null && i.gstRate !== undefined ? { gstRate: i.gstRate } : {}),
          name: i.name,
          unit: i.unit || '1 Piece',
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
        openPdfAfter,
        selectedKarigarId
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
    if (e.key === 'Escape') {
      setItemSearch('');
    } else if (e.key === 'ArrowDown') {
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
      } else if (itemSearch.trim()) {
        addQuickCustomItem(itemSearch);
      }
    }
  };

  const hasSearchQuery = itemSearch.trim().length > 0;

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
          grid-template-columns: 1fr 365px;
          gap: 10px;
          padding: 10px;
        }
        .pos-left-col {
          display: flex;
          flex-direction: column;
          min-height: 0;
          gap: 8px;
        }
        .pos-right-col {
          display: flex;
          flex-direction: column;
          gap: 8px;
          overflow-y: auto;
          align-content: start;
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

      <header
        style={{
          background: '#141816',
          color: '#ffffff',
          padding: '8px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <strong style={{ fontSize: '1.02rem', color: '#86efac' }}>
            DEWASI MART &mdash; Counter POS
          </strong>
          <span style={{ fontSize: '0.76rem', color: '#cbd5cf' }}>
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
        <div className="alert alert-error" style={{ margin: '8px 10px 0' }}>
          {error}
        </div>
      )}

      <div className="pos-main-grid">
        <div className="pos-left-col">
          <div style={{ position: 'relative' }}>
            <div
              className="card-box"
              style={{
                padding: '10px 12px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                alignItems: 'center',
              }}
            >
              <input
                ref={searchInputRef}
                autoFocus
                className="input-control"
                style={{
                  flex: '1 1 240px',
                  fontSize: '0.95rem',
                  padding: '10px 13px',
                  borderColor: 'var(--green)',
                }}
                placeholder="Type item name or SKU (press Enter to add — works for non-catalog items too)..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
              />
              <VoiceInputButton
                label="Speak Items (AI)"
                busy={voiceBusy}
                onAudioCaptured={(audioBlob) => handleVoiceInput({ audioBlob })}
                onTextSubmit={(textPrompt) => handleVoiceInput({ textPrompt })}
                onError={(msg) => setError(msg)}
              />
            </div>

            {hasSearchQuery && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  background: '#ffffff',
                  border: '1px solid var(--green)',
                  borderRadius: '10px',
                  boxShadow: 'var(--shadow-lg)',
                  maxHeight: '280px',
                  overflowY: 'auto',
                  zIndex: 40,
                  padding: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                {matchingCatalog.map((entry, idx) => {
                  const isSelected = idx === highlightIdx;
                  return (
                    <button
                      key={entry._optionKey}
                      type="button"
                      onClick={() => addCatalogItem(entry)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '7px',
                        border: 'none',
                        textAlign: 'left',
                        background: isSelected ? 'var(--green)' : '#ffffff',
                        color: isSelected ? '#ffffff' : 'var(--text)',
                        fontSize: '0.86rem',
                        fontWeight: isSelected ? 600 : 500,
                      }}
                    >
                      <span>
                        {isSelected ? '↵ ' : ''}
                        <strong>{entry.name}</strong>{' '}
                        <span style={{ opacity: 0.85, fontSize: '0.78rem' }}>
                          ({entry._displayUnit} &bull; {entry.sku})
                        </span>
                      </span>
                      <span style={{ whiteSpace: 'nowrap', fontSize: '0.84rem', fontWeight: 700 }}>
                        {formatINR(entry._displayPrice)} | Stock: {entry._displayStock}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => addQuickCustomItem(itemSearch)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '7px',
                    border: matchingCatalog.length > 0 ? '1px dashed var(--green)' : 'none',
                    textAlign: 'left',
                    background: matchingCatalog.length === 0 ? 'var(--green)' : 'var(--green-soft)',
                    color: matchingCatalog.length === 0 ? '#ffffff' : 'var(--green-dark)',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                  }}
                >
                  <span>
                    {matchingCatalog.length === 0 ? '↵ Press Enter to add ' : '+ Add Custom Item '}
                    &ldquo;{itemSearch.trim()}&rdquo;
                  </span>
                  <span style={{ fontSize: '0.76rem' }}>Non-catalog item</span>
                </button>
              </div>
            )}
          </div>

          <div
            className="table-wrap"
            style={{ flex: 1, minHeight: '260px', overflowY: 'auto', background: '#ffffff' }}
          >
            {billItems.length === 0 ? (
              <div style={{ padding: '56px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <strong style={{ display: 'block', marginBottom: '6px', fontSize: '1rem' }}>
                  Ready for Billing
                </strong>
                Type any item above or tap <strong>Speak Items (AI)</strong> and say e.g.{' '}
                <em>&ldquo;2 Apex 20 litre, 5 CPVC elbow half inch&rdquo;</em>.
              </div>
            ) : (
              <table className="data-table" style={{ minWidth: '680px' }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Item Name</th>
                    <th>Qty [F2]</th>
                    <th>Pack / Unit</th>
                    <th>Rate ₹ [F6]</th>
                    <th>Disc ₹ [F7]</th>
                    <th>Amount</th>
                    <th>Del [F4]</th>
                  </tr>
                </thead>
                <tbody>
                  {billItems.map((item, idx) => {
                    const isActive = idx === activeRowIdx;
                    const needsRate = item.price === '' || Number(item.price) <= 0;
                    const lineAmt = Math.max(
                      0,
                      (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1) -
                        (Number(item.itemDiscount) || 0)
                    );
                    const hasVariants =
                      Array.isArray(item.availableVariants) && item.availableVariants.length > 0;
                    return (
                      <tr
                        key={`${item.productId}-${item.variantId || 'base'}-${idx}`}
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
                            style={{ width: '68px', padding: '5px 7px', fontWeight: 700 }}
                            value={item.quantity}
                            onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (needsRate) rateRefs.current[idx]?.focus();
                                else searchInputRef.current?.focus();
                              }
                            }}
                          />
                        </td>
                        <td>
                          {hasVariants ? (
                            <select
                              className="select-control"
                              style={{ padding: '5px 7px', fontSize: '0.8rem', minWidth: '108px', fontWeight: 600 }}
                              value={item.variantId || ''}
                              onChange={(e) => handleChangeLineVariant(idx, e.target.value)}
                            >
                              {item.availableVariants.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.unit} ({formatINR(v.price)})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              className="input-control"
                              style={{ width: '82px', padding: '5px 7px', fontSize: '0.8rem' }}
                              value={item.unit}
                              onChange={(e) => updateLine(idx, 'unit', e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  searchInputRef.current?.focus();
                                }
                              }}
                            />
                          )}
                        </td>
                        <td>
                          <input
                            ref={(el) => {
                              rateRefs.current[idx] = el;
                            }}
                            type="number"
                            min="0"
                            placeholder="Rate ₹"
                            className="input-control"
                            style={{
                              width: '88px',
                              padding: '5px 7px',
                              fontWeight: needsRate ? 700 : 500,
                              borderColor: needsRate ? 'var(--danger)' : undefined,
                            }}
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
                            style={{ width: '72px', padding: '5px 7px' }}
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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', flexShrink: 0 }}>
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

        <div className="pos-right-col">
          <div className="card-box" style={{ padding: '10px 12px' }}>
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '6px' }}>
              Customer [Alt+C]
            </strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <input
                ref={custInputRef}
                className="input-control"
                style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                placeholder="Name (Walk-in)"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
              />
              <input
                className="input-control"
                type="tel"
                maxLength={10}
                style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                placeholder="10-digit Phone"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
              />
              <input
                className="input-control"
                style={{ padding: '6px 8px', fontSize: '0.8rem' }}
                placeholder="Village"
                value={custVillage}
                onChange={(e) => setCustVillage(e.target.value)}
              />
              <input
                className="input-control"
                style={{ padding: '6px 8px', fontSize: '0.8rem' }}
                placeholder="Address"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
              />
            </div>

            {matchingCustomers.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                {matchingCustomers.map((c) => (
                  <button
                    key={`${c.name}-${c.phone}`}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.74rem', padding: '4px 7px' }}
                    onClick={() => pickCustomer(c)}
                  >
                    {c.name} ({c.phone || c.village})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card-box" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <span>Items: {billItems.length} | Qty: {totalQty}</span>
              <span>Subtotal: {formatINR(rawItemsSubtotal)}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <div className="form-field">
                <label style={{ fontSize: '0.74rem' }}>Bill Discount ₹ [F9]</label>
                <input
                  ref={billDiscInputRef}
                  type="number"
                  min="0"
                  className="input-control"
                  style={{ padding: '5px 8px', fontSize: '0.84rem' }}
                  value={billDiscount}
                  onChange={(e) => setBillDiscount(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
              </div>
              <div className="form-field">
                <label style={{ fontSize: '0.74rem' }}>Delivery ₹ [F8]</label>
                <input
                  ref={deliveryInputRef}
                  type="number"
                  min="0"
                  className="input-control"
                  style={{ padding: '5px 8px', fontSize: '0.84rem' }}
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
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong style={{ fontSize: '0.88rem', color: 'var(--green-dark)' }}>TOTAL</strong>
                {totalDiscount > 0 && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--green-dark)' }}>
                    Disc: -{formatINR(totalDiscount)}
                  </div>
                )}
              </div>
              <strong style={{ fontSize: '1.35rem', color: 'var(--green-dark)' }}>
                {formatINR(total)}
              </strong>
            </div>

            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                Payment Received (Split Cash + UPI)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'cash' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '5px 4px', fontSize: '0.73rem' }}
                  onClick={() => setPayPreset('cash')}
                >
                  All Cash
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'upi' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '5px 4px', fontSize: '0.73rem' }}
                  onClick={() => setPayPreset('upi')}
                >
                  All UPI
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${payPreset === 'split' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '5px 4px', fontSize: '0.73rem' }}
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
                  style={{ padding: '5px 4px', fontSize: '0.73rem' }}
                  onClick={() => setPayPreset('udhaar')}
                >
                  Udhaar
                </button>
              </div>
            </div>

            {payPreset === 'split' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <div className="form-field">
                  <label style={{ fontSize: '0.73rem' }}>Cash Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ padding: '5px 8px', fontWeight: 700 }}
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
                <div className="form-field">
                  <label style={{ fontSize: '0.73rem' }}>UPI / Bank Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    style={{ padding: '5px 8px', fontWeight: 700 }}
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
                fontSize: '0.82rem',
                fontWeight: 700,
                padding: '5px 8px',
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

            <div
              style={{
                background: 'var(--surface)',
                border: '1px dashed var(--border-strong)',
                borderRadius: '6px',
                padding: '7px 8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Painter / Plumber (Private &bull; Not on Bill)
                </span>
                {onQuickAddKarigar && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', padding: '1px 6px', color: 'var(--green-dark)' }}
                    onClick={() => setShowQuickKarigar(!showQuickKarigar)}
                  >
                    {showQuickKarigar ? 'Close' : '+ New'}
                  </button>
                )}
              </div>

              <select
                className="select-control"
                style={{ width: '100%', padding: '5px 8px', fontSize: '0.8rem' }}
                value={selectedKarigarId}
                onChange={(e) => setSelectedKarigarId(e.target.value)}
              >
                <option value="">None (Direct Customer)</option>
                {karigars.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.trade})
                  </option>
                ))}
              </select>

              {showQuickKarigar && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '6px' }}>
                  <input
                    className="input-control"
                    style={{ padding: '4px 6px', fontSize: '0.76rem' }}
                    placeholder="Name *"
                    value={qkName}
                    onChange={(e) => setQkName(e.target.value)}
                  />
                  <input
                    className="input-control"
                    style={{ padding: '4px 6px', fontSize: '0.76rem' }}
                    placeholder="Phone"
                    maxLength={10}
                    value={qkPhone}
                    onChange={(e) => setQkPhone(e.target.value)}
                  />
                  <select
                    className="select-control"
                    style={{ padding: '4px 6px', fontSize: '0.76rem' }}
                    value={qkTrade}
                    onChange={(e) => setQkTrade(e.target.value)}
                  >
                    <option value="Painter">Painter</option>
                    <option value="Plumber">Plumber</option>
                    <option value="Mason">Mason</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '4px 6px', fontSize: '0.74rem' }}
                    disabled={savingQk}
                    onClick={handleQuickAddKarigar}
                  >
                    {savingQk ? '...' : 'Save'}
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <select
                className="select-control"
                style={{ padding: '5px 8px', fontSize: '0.8rem' }}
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
                style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                placeholder="Remarks [Alt+R]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}>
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
              style={{ padding: '10px' }}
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
                    <span>{i.name} ({i.unit}) &times; {i.quantity}</span>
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