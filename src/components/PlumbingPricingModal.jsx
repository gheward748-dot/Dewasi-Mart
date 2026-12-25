import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

const PLUMBING_SUB_PRESETS = [
  { name: 'CPVC Pipes', label: 'CPVC Pipes', purchaseDiscPct: '62', sellingDiscPct: '45' },
  { name: 'CPVC Fittings', label: 'CPVC Fittings', purchaseDiscPct: '65', sellingDiscPct: '50' },
  { name: 'CPVC Brass Fittings', label: 'CPVC Brass Fittings', purchaseDiscPct: '52', sellingDiscPct: '35' },
  { name: 'uPVC Pipes', label: 'uPVC Pipes', purchaseDiscPct: '60', sellingDiscPct: '45' },
  { name: 'uPVC Fittings', label: 'uPVC Fittings', purchaseDiscPct: '62', sellingDiscPct: '48' },
  { name: 'SWR Pipes & Fittings', label: 'SWR Pipes & Fittings', purchaseDiscPct: '58', sellingDiscPct: '42' },
  { name: 'Valves & Taps', label: 'Valves & Taps', purchaseDiscPct: '50', sellingDiscPct: '30' },
];

export function calcPriceFromList({
  listPrice,
  discPct,
  isBasicPlusGst = false,
  gstPct = 18,
}) {
  const base = Math.max(0, Number(listPrice) || 0);
  const disc = Math.min(99, Math.max(0, Number(discPct) || 0));
  const afterDisc = base * (1 - disc / 100);
  const finalVal = isBasicPlusGst
    ? afterDisc * (1 + Math.max(0, Number(gstPct) || 0) / 100)
    : afterDisc;
  return Math.round(finalVal);
}

export function getRuleKey(category, subCategory) {
  return `${String(category || '').trim()}::${String(subCategory || '').trim()}`;
}

export default function PlumbingPricingModal({
  categoriesList = [],
  subCategoriesList = [],
  products = [],
  pricingRules = {},
  onCreatePlumbingSubCategories,
  onSavePricingRules,
  onApplyDiscountsToSubCategory,
  onBulkAddProducts,
  onClose,
  showToast,
}) {
  const defaultPlumbingCat = useMemo(() => {
    const found = categoriesList.find((c) =>
      /plumb|pipe|cpvc|sanitary/i.test(c.name)
    );
    return found?.name || categoriesList[0]?.name || 'Plumbing and pipes';
  }, [categoriesList]);

  const [tab, setTab] = useState('rules'); // 'rules' | 'bulk'
  const [selectedCat, setSelectedCat] = useState(defaultPlumbingCat);
  const [rulesDraft, setRulesDraft] = useState(() => ({ ...(pricingRules || {}) }));
  const [savingRules, setSavingRules] = useState(false);
  const [applyingKey, setApplyingKey] = useState('');
  const [creatingSubs, setCreatingSubs] = useState(false);

  const categorySubs = useMemo(
    () => subCategoriesList.filter((s) => s.parentCategory === selectedCat),
    [subCategoriesList, selectedCat]
  );

  // Bulk Add State
  const [bulkSubCat, setBulkSubCat] = useState(
    () => subCategoriesList.find((s) => s.parentCategory === defaultPlumbingCat)?.name || ''
  );
  const [bulkRows, setBulkRows] = useState([
    { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
    { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
    { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
  ]);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);

  const activeBulkSub = categorySubs.some((s) => s.name === bulkSubCat)
    ? bulkSubCat
    : categorySubs[0]?.name || '';

  const getRuleFor = (cat, sub) => {
    const key = getRuleKey(cat, sub);
    const saved = rulesDraft[key];
    if (saved) return saved;
    const preset = PLUMBING_SUB_PRESETS.find(
      (p) => p.name.toLowerCase() === String(sub || '').toLowerCase()
    );
    return {
      purchaseDiscPct: preset ? preset.purchaseDiscPct : '55',
      sellingDiscPct: preset ? preset.sellingDiscPct : '40',
      isBasicPlusGst: false,
      gstPct: '18',
    };
  };

  const updateRuleField = (cat, sub, field, value) => {
    const key = getRuleKey(cat, sub);
    const cur = getRuleFor(cat, sub);
    setRulesDraft((prev) => ({
      ...prev,
      [key]: { ...cur, [field]: value },
    }));
  };

  const handleAddPresetSubCategories = async () => {
    setCreatingSubs(true);
    try {
      await onCreatePlumbingSubCategories(selectedCat, PLUMBING_SUB_PRESETS);
      // Seed default discount rules for any newly added presets
      setRulesDraft((prev) => {
        const next = { ...prev };
        PLUMBING_SUB_PRESETS.forEach((p) => {
          const key = getRuleKey(selectedCat, p.name);
          if (!next[key]) {
            next[key] = {
              purchaseDiscPct: p.purchaseDiscPct,
              sellingDiscPct: p.sellingDiscPct,
              isBasicPlusGst: false,
              gstPct: '18',
            };
          }
        });
        return next;
      });
      if (!activeBulkSub) {
        setBulkSubCat(PLUMBING_SUB_PRESETS[0].name);
      }
    } finally {
      setCreatingSubs(false);
    }
  };

  const handleSaveRulesOnly = async () => {
    setSavingRules(true);
    try {
      await onSavePricingRules(rulesDraft);
    } finally {
      setSavingRules(false);
    }
  };

  const handleApplyToExisting = async (subName) => {
    const rule = getRuleFor(selectedCat, subName);
    const matching = products.filter(
      (p) => p.category === selectedCat && p.subCategory === subName && Number(p.mrp) > 0
    );
    if (matching.length === 0) {
      showToast(`No existing items with List Price (MRP) found under "${subName}".`);
      return;
    }
    if (
      !window.confirm(
        `Recalculate Purchase Cost (${rule.purchaseDiscPct}% off) & Selling Price (${rule.sellingDiscPct}% off) for all ${matching.length} item(s) in "${subName}"?`
      )
    ) {
      return;
    }

    setApplyingKey(subName);
    try {
      await onSavePricingRules(rulesDraft);
      await onApplyDiscountsToSubCategory(selectedCat, subName, rule);
    } finally {
      setApplyingKey('');
    }
  };

  const bulkRule = getRuleFor(selectedCat, activeBulkSub);

  const handleParsePaste = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed = lines
      .map((line) => {
        const parts = line.split(/[,|\t]/).map((s) => s.trim());
        if (parts.length >= 3) {
          return {
            name: parts[0],
            unit: parts[1] || '1 Piece',
            listPrice: parts[2].replace(/[^\d.]/g, ''),
            stock: (parts[3] || '10').replace(/[^\d]/g, '') || '10',
          };
        }
        if (parts.length === 2) {
          return {
            name: parts[0],
            unit: '1 Piece',
            listPrice: parts[1].replace(/[^\d.]/g, ''),
            stock: '10',
          };
        }
        return null;
      })
      .filter((r) => r && r.name && Number(r.listPrice) > 0);

    if (parsed.length === 0) {
      showToast('Use format: Item Name, Size, List Price (one per line)');
      return;
    }
    setBulkRows(parsed);
    setPasteText('');
    setShowPasteBox(false);
    showToast(`Loaded ${parsed.length} items ready to review & save!`);
  };

  const handleSaveBulkItems = async (e) => {
    e.preventDefault();
    if (!activeBulkSub) {
      showToast('Create or select a sub-category first.');
      return;
    }
    const validRows = bulkRows.filter(
      (r) => r.name.trim() && Number(r.listPrice) > 0
    );
    if (validRows.length === 0) {
      showToast('Enter at least one item with Name and List Price (₹).');
      return;
    }

    const newProducts = validRows.map((r, idx) => {
      const listNum = Number(r.listPrice);
      const mrpWithGst = bulkRule.isBasicPlusGst
        ? Math.round(listNum * (1 + (Number(bulkRule.gstPct) || 18) / 100))
        : Math.round(listNum);
      const buyPrice = calcPriceFromList({
        listPrice: listNum,
        discPct: bulkRule.purchaseDiscPct,
        isBasicPlusGst: bulkRule.isBasicPlusGst,
        gstPct: bulkRule.gstPct,
      });
      const sellPrice = calcPriceFromList({
        listPrice: listNum,
        discPct: bulkRule.sellingDiscPct,
        isBasicPlusGst: bulkRule.isBasicPlusGst,
        gstPct: bulkRule.gstPct,
      });

      return {
        id: `dm-plm-${Date.now()}-${idx}`,
        sku: `DM-PLM-${Math.floor(100 + Math.random() * 900)}-${idx + 1}`,
        name: r.name.trim(),
        category: selectedCat,
        subCategory: activeBulkSub,
        unit: r.unit.trim() || '1 Piece',
        listPrice: listNum,
        mrp: Math.max(sellPrice, mrpWithGst),
        purchasePrice: buyPrice,
        price: Math.max(1, sellPrice),
        gstRate: 0, // Composition GST (GST already included in purchasePrice)
        purchaseDiscPct: Number(bulkRule.purchaseDiscPct) || 0,
        sellingDiscPct: Number(bulkRule.sellingDiscPct) || 0,
        stock: Math.max(0, Math.floor(Number(r.stock) || 0)),
        badge: '',
        imageUrl: '',
        featured: false,
        bestseller: false,
        description: `${activeBulkSub} — ${selectedCat} item at Dewasi Mart.`,
        specs: {},
      };
    });

    setSavingBulk(true);
    try {
      await onSavePricingRules(rulesDraft);
      await onBulkAddProducts(newProducts);
      setBulkRows([
        { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
        { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
        { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
      ]);
      onClose();
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.58)',
        zIndex: 85,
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
          maxWidth: '920px',
          maxHeight: '92vh',
          overflowY: 'auto',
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
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>
              Plumbing Sub-Categories, Discounts &amp; Price List
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Set separate Purchase Discount % &amp; Selling Discount % for CPVC Pipes, CPVC Fittings, CPVC Brass Fittings, etc.
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Category Selector + Tabs */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'rules' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('rules')}
            >
              1. Discount Rules by Sub-Category
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'bulk' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('bulk')}
            >
              2. Bulk Add Items from List
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>Category:</label>
            <select
              className="select-control"
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
            >
              {categoriesList.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {categorySubs.length === 0 ? (
          <div
            className="alert alert-info"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '16px',
            }}
          >
            <div>
              <strong>No sub-categories under &ldquo;{selectedCat}&rdquo; yet!</strong>
              <div style={{ fontSize: '0.82rem', marginTop: '3px' }}>
                Click the button to create CPVC Pipes, CPVC Fittings, CPVC Brass Fittings, uPVC Pipes, uPVC Fittings, SWR &amp; Valves automatically.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={creatingSubs}
              onClick={handleAddPresetSubCategories}
            >
              {creatingSubs ? 'Creating...' : '+ Create Plumbing Sub-Categories'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={creatingSubs}
              onClick={handleAddPresetSubCategories}
            >
              {creatingSubs ? 'Adding...' : '+ Add Missing Plumbing Presets'}
            </button>
          </div>
        )}

        {/* TAB 1: SUB-CATEGORY DISCOUNT RULES */}
        {tab === 'rules' && categorySubs.length > 0 && (
          <>
            <div className="table-wrap" style={{ marginBottom: '14px' }}>
              <table className="data-table" style={{ minWidth: '720px' }}>
                <thead>
                  <tr>
                    <th>Sub-Category</th>
                    <th>List Price Type</th>
                    <th>Purchase Disc %</th>
                    <th>Selling Disc %</th>
                    <th>Sample on ₹100 List</th>
                    <th>Apply to Items</th>
                  </tr>
                </thead>
                <tbody>
                  {categorySubs.map((sub) => {
                    const rule = getRuleFor(selectedCat, sub.name);
                    const sampleBuy = calcPriceFromList({
                      listPrice: 100,
                      discPct: rule.purchaseDiscPct,
                      isBasicPlusGst: rule.isBasicPlusGst,
                      gstPct: rule.gstPct,
                    });
                    const sampleSell = calcPriceFromList({
                      listPrice: 100,
                      discPct: rule.sellingDiscPct,
                      isBasicPlusGst: rule.isBasicPlusGst,
                      gstPct: rule.gstPct,
                    });
                    const itemCount = products.filter(
                      (p) => p.category === selectedCat && p.subCategory === sub.name
                    ).length;

                    return (
                      <tr key={sub.id}>
                        <td>
                          <strong>{sub.label || sub.name}</strong>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            {itemCount} item(s)
                          </div>
                        </td>
                        <td>
                          <select
                            className="select-control"
                            style={{ padding: '5px 7px', fontSize: '0.78rem' }}
                            value={rule.isBasicPlusGst ? 'basic' : 'mrp'}
                            onChange={(e) =>
                              updateRuleField(
                                selectedCat,
                                sub.name,
                                'isBasicPlusGst',
                                e.target.value === 'basic'
                              )
                            }
                          >
                            <option value="mrp">Includes GST (MRP)</option>
                            <option value="basic">Basic Rate (+18% GST)</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max="95"
                            step="any"
                            className="input-control"
                            style={{ width: '82px', padding: '5px 8px', fontWeight: 700 }}
                            value={rule.purchaseDiscPct}
                            onChange={(e) =>
                              updateRuleField(selectedCat, sub.name, 'purchaseDiscPct', e.target.value)
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max="95"
                            step="any"
                            className="input-control"
                            style={{ width: '82px', padding: '5px 8px', fontWeight: 700 }}
                            value={rule.sellingDiscPct}
                            onChange={(e) =>
                              updateRuleField(selectedCat, sub.name, 'sellingDiscPct', e.target.value)
                            }
                          />
                        </td>
                        <td style={{ fontSize: '0.8rem' }}>
                          Buy: <strong>₹{sampleBuy}</strong> | Sell:{' '}
                          <strong style={{ color: 'var(--green-dark)' }}>₹{sampleSell}</strong>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={applyingKey === sub.name || itemCount === 0}
                            onClick={() => handleApplyToExisting(sub.name)}
                          >
                            {applyingKey === sub.name ? 'Updating...' : 'Recalc All'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={savingRules}
                onClick={handleSaveRulesOnly}
              >
                {savingRules ? 'Saving...' : 'Save Discount Rules'}
              </button>
            </div>
          </>
        )}

        {/* TAB 2: BULK ADD PLUMBING ITEMS */}
        {tab === 'bulk' && categorySubs.length > 0 && (
          <form onSubmit={handleSaveBulkItems}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
                alignItems: 'center',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                padding: '12px',
                marginBottom: '12px',
              }}
            >
              <div className="form-field" style={{ flex: '1 1 200px' }}>
                <label>Sub-Category *</label>
                <select
                  className="select-control"
                  value={activeBulkSub}
                  onChange={(e) => setBulkSubCat(e.target.value)}
                >
                  {categorySubs.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.label || s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field" style={{ width: '130px' }}>
                <label>Purchase Disc %</label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="any"
                  className="input-control"
                  value={bulkRule.purchaseDiscPct}
                  onChange={(e) =>
                    updateRuleField(selectedCat, activeBulkSub, 'purchaseDiscPct', e.target.value)
                  }
                />
              </div>
              <div className="form-field" style={{ width: '130px' }}>
                <label>Selling Disc %</label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="any"
                  className="input-control"
                  value={bulkRule.sellingDiscPct}
                  onChange={(e) =>
                    updateRuleField(selectedCat, activeBulkSub, 'sellingDiscPct', e.target.value)
                  }
                />
              </div>
              <div className="form-field" style={{ width: '170px' }}>
                <label>List Price Mode</label>
                <select
                  className="select-control"
                  value={bulkRule.isBasicPlusGst ? 'basic' : 'mrp'}
                  onChange={(e) =>
                    updateRuleField(
                      selectedCat,
                      activeBulkSub,
                      'isBasicPlusGst',
                      e.target.value === 'basic'
                    )
                  }
                >
                  <option value="mrp">Includes GST (MRP)</option>
                  <option value="basic">Basic Rate (+18% GST)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Just type <strong>Name, Size &amp; Company List Price</strong> — Buy &amp; Sell ₹ auto-calculate!
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPasteBox(!showPasteBox)}
              >
                {showPasteBox ? 'Hide Quick Paste' : 'Paste List (CSV / Lines)'}
              </button>
            </div>

            {showPasteBox && (
              <div className="card-box" style={{ marginBottom: '12px', padding: '12px', borderColor: 'var(--green)' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Paste lines as: Item Name, Size/Unit, List Price (₹), Stock
                </label>
                <textarea
                  rows={4}
                  className="input-control"
                  placeholder={'CPVC Brass Elbow 90 Deg, 20mm (3/4"), 215, 20\nCPVC Brass Tee, 20mm (3/4"), 260, 15'}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={handleParsePaste}
                >
                  Load Pasted Lines into Table
                </button>
              </div>
            )}

            <div className="table-wrap" style={{ marginBottom: '12px' }}>
              <table className="data-table" style={{ minWidth: '640px' }}>
                <thead>
                  <tr>
                    <th>Item Name *</th>
                    <th>Size / Unit</th>
                    <th>List Price (₹) *</th>
                    <th>Buy ₹ (Auto)</th>
                    <th>Sell ₹ (Auto)</th>
                    <th>Stock</th>
                    <th>Del</th>
                  </tr>
                </thead>
                <tbody>
                  {bulkRows.map((row, idx) => {
                    const hasList = Number(row.listPrice) > 0;
                    const buyRs = hasList
                      ? calcPriceFromList({
                          listPrice: row.listPrice,
                          discPct: bulkRule.purchaseDiscPct,
                          isBasicPlusGst: bulkRule.isBasicPlusGst,
                          gstPct: bulkRule.gstPct,
                        })
                      : 0;
                    const sellRs = hasList
                      ? calcPriceFromList({
                          listPrice: row.listPrice,
                          discPct: bulkRule.sellingDiscPct,
                          isBasicPlusGst: bulkRule.isBasicPlusGst,
                          gstPct: bulkRule.gstPct,
                        })
                      : 0;

                    return (
                      <tr key={idx}>
                        <td>
                          <input
                            className="input-control"
                            style={{ padding: '6px 8px', fontSize: '0.84rem' }}
                            placeholder="e.g., CPVC Elbow 90 Deg"
                            value={row.name}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="input-control"
                            style={{ width: '105px', padding: '6px 8px', fontSize: '0.84rem' }}
                            placeholder="e.g., 20mm"
                            value={row.unit}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            className="input-control"
                            style={{ width: '96px', padding: '6px 8px', fontSize: '0.84rem', fontWeight: 700 }}
                            placeholder="List ₹"
                            value={row.listPrice}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, listPrice: e.target.value } : r
                                )
                              )
                            }
                          />
                        </td>
                        <td>{hasList ? formatINR(buyRs) : '-'}</td>
                        <td>
                          <strong style={{ color: 'var(--green-dark)' }}>
                            {hasList ? formatINR(sellRs) : '-'}
                          </strong>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            className="input-control"
                            style={{ width: '68px', padding: '6px 8px', fontSize: '0.84rem' }}
                            value={row.stock}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, stock: e.target.value } : r))
                              )
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              setBulkRows((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            X
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setBulkRows((prev) => [
                    ...prev,
                    { name: '', unit: '1 Piece', listPrice: '', stock: '10' },
                  ])
                }
              >
                + Add Another Row
              </button>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingBulk}>
                  {savingBulk ? 'Saving to Cloud...' : 'Save All Plumbing Items'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}