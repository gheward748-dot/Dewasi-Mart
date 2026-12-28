import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { aiService } from '../services/aiService';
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

const DEFAULT_BRANDS = ['Ashirvad', 'Astral', 'Prince', 'Supreme', 'Finolex'];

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

export function getRuleKey(category, subCategory, brand = '') {
  const b = String(brand || '').trim().toLowerCase();
  return b
    ? `${String(category || '').trim()}::${String(subCategory || '').trim()}::${b}`
    : `${String(category || '').trim()}::${String(subCategory || '').trim()}`;
}

export default function PlumbingPricingModal({
  categoriesList = [],
  subCategoriesList = [],
  products = [],
  pricingRules = {},
  aiSettings = {},
  onOpenAiSettings,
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

  const discoveredBrands = useMemo(() => {
    const set = new Set(DEFAULT_BRANDS);
    products.forEach((p) => {
      if (p.brand) set.add(String(p.brand).trim());
      (p.variants || []).forEach((v) => {
        if (v?.brand) set.add(String(v.brand).trim());
      });
    });
    return Array.from(set).filter(Boolean);
  }, [products]);

  const [tab, setTab] = useState('rules'); // 'rules' | 'pdf' | 'bulk'
  const [selectedCat, setSelectedCat] = useState(defaultPlumbingCat);
  const [brandsList, setBrandsList] = useState(discoveredBrands);
  const [selectedBrand, setSelectedBrand] = useState(''); // '' = Default / All
  const [customBrandInput, setCustomBrandInput] = useState('');

  const [rulesDraft, setRulesDraft] = useState(() => ({ ...(pricingRules || {}) }));
  const [savingRules, setSavingRules] = useState(false);
  const [applyingKey, setApplyingKey] = useState('');
  const [creatingSubs, setCreatingSubs] = useState(false);

  const categorySubs = useMemo(
    () => subCategoriesList.filter((s) => s.parentCategory === selectedCat),
    [subCategoriesList, selectedCat]
  );

  // PDF Brand Price List Import State
  const [pdfBrand, setPdfBrand] = useState(discoveredBrands[0] || 'Astral');
  const [pdfSubCat, setPdfSubCat] = useState(
    () => subCategoriesList.find((s) => s.parentCategory === defaultPlumbingCat)?.name || ''
  );
  const [pdfHint, setPdfHint] = useState('');
  const [pdfRows, setPdfRows] = useState([]);
  const [readingPdf, setReadingPdf] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);

  // Bulk Manual Add State
  const [bulkBrand, setBulkBrand] = useState(discoveredBrands[0] || 'Ashirvad');
  const [bulkSubCat, setBulkSubCat] = useState(
    () => subCategoriesList.find((s) => s.parentCategory === defaultPlumbingCat)?.name || ''
  );
  const [bulkRows, setBulkRows] = useState([
    { name: '', unit: '1/2"', listPrice: '', stock: '10' },
    { name: '', unit: '3/4"', listPrice: '', stock: '10' },
    { name: '', unit: '1"', listPrice: '', stock: '10' },
  ]);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);

  const activePdfSub = categorySubs.some((s) => s.name === pdfSubCat)
    ? pdfSubCat
    : categorySubs[0]?.name || '';

  const activeBulkSub = categorySubs.some((s) => s.name === bulkSubCat)
    ? bulkSubCat
    : categorySubs[0]?.name || '';

  const getRuleFor = (cat, sub, brand = '') => {
    const brandKey = brand ? getRuleKey(cat, sub, brand) : null;
    if (brandKey && rulesDraft[brandKey]) return rulesDraft[brandKey];
    const baseKey = getRuleKey(cat, sub);
    if (rulesDraft[baseKey]) return rulesDraft[baseKey];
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

  const updateRuleField = (cat, sub, field, value, brand = '') => {
    const key = getRuleKey(cat, sub, brand);
    const cur = getRuleFor(cat, sub, brand);
    setRulesDraft((prev) => ({
      ...prev,
      [key]: { ...cur, [field]: value },
    }));
  };

  const handleAddBrandName = () => {
    const clean = customBrandInput.trim();
    if (!clean) return;
    if (!brandsList.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setBrandsList((prev) => [...prev, clean]);
    }
    setSelectedBrand(clean);
    setPdfBrand(clean);
    setBulkBrand(clean);
    setCustomBrandInput('');
  };

  const handleAddPresetSubCategories = async () => {
    setCreatingSubs(true);
    try {
      await onCreatePlumbingSubCategories(selectedCat, PLUMBING_SUB_PRESETS);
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
      if (!activeBulkSub) setBulkSubCat(PLUMBING_SUB_PRESETS[0].name);
      if (!activePdfSub) setPdfSubCat(PLUMBING_SUB_PRESETS[0].name);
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
    const rule = getRuleFor(selectedCat, subName, selectedBrand);
    const matching = products.filter((p) => {
      if (p.category !== selectedCat || p.subCategory !== subName) return false;
      if (!selectedBrand) return true;
      return (
        String(p.brand || '').toLowerCase() === selectedBrand.toLowerCase() ||
        (Array.isArray(p.variants) &&
          p.variants.some(
            (v) => String(v.brand || '').toLowerCase() === selectedBrand.toLowerCase()
          ))
      );
    });

    if (matching.length === 0) {
      showToast(
        `No existing items found under "${subName}"${
          selectedBrand ? ` for brand "${selectedBrand}"` : ''
        }.`
      );
      return;
    }

    if (
      !window.confirm(
        `Recalculate Purchase Cost (${rule.purchaseDiscPct}% off) & Selling Price (${rule.sellingDiscPct}% off) for ${
          selectedBrand || 'all items'
        } in "${subName}" (${matching.length} product(s))?`
      )
    ) {
      return;
    }

    setApplyingKey(subName);
    try {
      await onSavePricingRules(rulesDraft);
      await onApplyDiscountsToSubCategory(selectedCat, subName, {
        ...rule,
        brand: selectedBrand,
      });
    } finally {
      setApplyingKey('');
    }
  };

  const pdfRule = getRuleFor(selectedCat, activePdfSub, pdfBrand);
  const bulkRule = getRuleFor(selectedCat, activeBulkSub, bulkBrand);

  const handleUploadBrandPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!aiSettings?.geminiApiKey) {
      showToast('Add your Gemini API Key in AI Settings first.');
      onOpenAiSettings?.();
      return;
    }
    if (!pdfBrand.trim()) {
      showToast('Enter or select the Brand Name first.');
      return;
    }

    setReadingPdf(true);
    try {
      const parsed = await aiService.parseBrandPriceListPdf({
        apiKey: aiSettings.geminiApiKey,
        file,
        brandName: pdfBrand.trim(),
        subCategory: activePdfSub,
        sectionHint: pdfHint.trim(),
        products,
      });

      const items = Array.isArray(parsed?.items) ? parsed.items : [];
      if (items.length === 0) {
        showToast('No items extracted. Try specifying a section hint or uploading clearer pages.');
        return;
      }

      setPdfRows(
        items.map((it, idx) => {
          const matchedProd = it.matchedProductId
            ? products.find((p) => p.id === it.matchedProductId) || null
            : null;
          return {
            _id: `pdf-row-${Date.now()}-${idx}`,
            matchedProductId: matchedProd ? matchedProd.id : '__NEW__',
            fittingName: matchedProd ? matchedProd.name : it.fittingName || 'Plumbing Fitting',
            unit: it.unit || '1/2"',
            listPrice: String(Number(it.listPrice) || 0),
            stock: '10',
          };
        })
      );
      showToast(
        `AI extracted ${items.length} item(s) for ${pdfBrand.trim()}! Review matches below and Save.`
      );
    } catch (err) {
      showToast(err.message || 'Could not read price list PDF.');
    } finally {
      setReadingPdf(false);
    }
  };

  const handleSavePdfToCatalog = async (e) => {
    e.preventDefault();
    const validRows = pdfRows.filter(
      (r) => r.fittingName.trim() && r.unit.trim() && Number(r.listPrice) > 0
    );
    if (validRows.length === 0) {
      showToast('No valid rows with Fitting Name, Size & List Price to save.');
      return;
    }

    const brandClean = pdfBrand.trim();
    const productUpdatesMap = new Map();
    const newFittingsMap = new Map();

    const makeVariantObj = (row, existingVariant = null) => {
      const listNum = Number(row.listPrice);
      const mrpWithGst = pdfRule.isBasicPlusGst
        ? Math.round(listNum * (1 + (Number(pdfRule.gstPct) || 18) / 100))
        : Math.round(listNum);
      const buyPrice = calcPriceFromList({
        listPrice: listNum,
        discPct: pdfRule.purchaseDiscPct,
        isBasicPlusGst: pdfRule.isBasicPlusGst,
        gstPct: pdfRule.gstPct,
      });
      const sellPrice = Math.max(
        1,
        calcPriceFromList({
          listPrice: listNum,
          discPct: pdfRule.sellingDiscPct,
          isBasicPlusGst: pdfRule.isBasicPlusGst,
          gstPct: pdfRule.gstPct,
        })
      );

      return {
        id: existingVariant?.id || `var-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        brand: brandClean,
        unit: row.unit.trim(),
        listPrice: listNum,
        purchasePrice: buyPrice,
        price: sellPrice,
        mrp: Math.max(sellPrice, mrpWithGst),
        stock: existingVariant
          ? Number(existingVariant.stock ?? 0)
          : Math.max(0, Math.floor(Number(row.stock) || 0)),
      };
    };

    validRows.forEach((row) => {
      if (row.matchedProductId && row.matchedProductId !== '__NEW__') {
        const baseProd =
          productUpdatesMap.get(row.matchedProductId) ||
          products.find((p) => p.id === row.matchedProductId);
        if (!baseProd) return;

        // Preserve any existing single-variant details into variants array if this product had no variants yet
        let nextVariants = Array.isArray(baseProd.variants) ? [...baseProd.variants] : [];
        if (nextVariants.length === 0 && baseProd.unit && Number(baseProd.price) > 0) {
          nextVariants.push({
            id: `var-orig-${baseProd.id}`,
            brand: baseProd.brand || 'Standard',
            unit: baseProd.unit,
            listPrice: baseProd.listPrice || baseProd.mrp || baseProd.price,
            purchasePrice: Number(baseProd.purchasePrice || 0),
            price: Number(baseProd.price),
            mrp: Number(baseProd.mrp || baseProd.price),
            stock: Number(baseProd.stock || 0),
          });
        }

        const existingIdx = nextVariants.findIndex(
          (v) =>
            String(v.brand || '').toLowerCase() === brandClean.toLowerCase() &&
            String(v.unit || '').toLowerCase() === row.unit.trim().toLowerCase()
        );

        if (existingIdx !== -1) {
          nextVariants[existingIdx] = makeVariantObj(row, nextVariants[existingIdx]);
        } else {
          nextVariants.push(makeVariantObj(row, null));
        }

        const lowest = [...nextVariants].sort((a, b) => Number(a.price) - Number(b.price))[0];
        const totalStock = nextVariants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);

        productUpdatesMap.set(baseProd.id, {
          ...baseProd,
          variants: nextVariants,
          price: Number(lowest?.price || baseProd.price),
          mrp: Number(lowest?.mrp || baseProd.mrp),
          purchasePrice: Number(lowest?.purchasePrice || baseProd.purchasePrice || 0),
          stock: totalStock,
        });
      } else {
        const key = row.fittingName.trim().toLowerCase();
        if (!newFittingsMap.has(key)) {
          newFittingsMap.set(key, {
            name: row.fittingName.trim(),
            variants: [],
          });
        }
        newFittingsMap.get(key).variants.push(makeVariantObj(row, null));
      }
    });

    const newProducts = Array.from(newFittingsMap.values()).map((grp, idx) => {
      const lowest = [...grp.variants].sort((a, b) => Number(a.price) - Number(b.price))[0];
      const totalStock = grp.variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
      return {
        id: `dm-plm-${Date.now()}-${idx}`,
        sku: `DM-PLM-${Math.floor(100 + Math.random() * 900)}-${idx + 1}`,
        name: grp.name,
        category: selectedCat,
        subCategory: activePdfSub,
        unit: lowest.unit,
        listPrice: lowest.listPrice,
        mrp: lowest.mrp,
        purchasePrice: lowest.purchasePrice,
        price: lowest.price,
        gstRate: 0,
        purchaseDiscPct: Number(pdfRule.purchaseDiscPct) || 0,
        sellingDiscPct: Number(pdfRule.sellingDiscPct) || 0,
        stock: totalStock,
        variants: grp.variants,
        badge: '',
        imageUrl: '',
        featured: false,
        bestseller: false,
        description: `${activePdfSub || selectedCat} fitting available across brands & sizes at Dewasi Mart.`,
        specs: {},
      };
    });

    const allToSave = [...Array.from(productUpdatesMap.values()), ...newProducts];

    setSavingPdf(true);
    try {
      await onSavePricingRules(rulesDraft);
      await onBulkAddProducts(allToSave);
      showToast(
        `Saved ${brandClean}: updated ${productUpdatesMap.size} existing product(s) & created ${newProducts.length} new product(s)!`
      );
      setPdfRows([]);
      onClose();
    } finally {
      setSavingPdf(false);
    }
  };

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

    const brandClean = bulkBrand.trim();
    const groupedMap = new Map();

    validRows.forEach((r) => {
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
      const sellPrice = Math.max(
        1,
        calcPriceFromList({
          listPrice: listNum,
          discPct: bulkRule.sellingDiscPct,
          isBasicPlusGst: bulkRule.isBasicPlusGst,
          gstPct: bulkRule.gstPct,
        })
      );

      const key = r.name.trim().toLowerCase();
      if (!groupedMap.has(key)) {
        groupedMap.set(key, { name: r.name.trim(), variants: [] });
      }
      groupedMap.get(key).variants.push({
        id: `var-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        brand: brandClean,
        unit: r.unit.trim() || '1 Piece',
        listPrice: listNum,
        purchasePrice: buyPrice,
        price: sellPrice,
        mrp: Math.max(sellPrice, mrpWithGst),
        stock: Math.max(0, Math.floor(Number(r.stock) || 0)),
      });
    });

    const newProducts = Array.from(groupedMap.values()).map((grp, idx) => {
      const lowest = [...grp.variants].sort((a, b) => Number(a.price) - Number(b.price))[0];
      const totalStock = grp.variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
      return {
        id: `dm-plm-${Date.now()}-${idx}`,
        sku: `DM-PLM-${Math.floor(100 + Math.random() * 900)}-${idx + 1}`,
        name: grp.name,
        category: selectedCat,
        subCategory: activeBulkSub,
        unit: lowest.unit,
        listPrice: lowest.listPrice,
        mrp: lowest.mrp,
        purchasePrice: lowest.purchasePrice,
        price: lowest.price,
        gstRate: 0,
        purchaseDiscPct: Number(bulkRule.purchaseDiscPct) || 0,
        sellingDiscPct: Number(bulkRule.sellingDiscPct) || 0,
        stock: totalStock,
        variants: grp.variants,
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
        { name: '', unit: '1/2"', listPrice: '', stock: '10' },
        { name: '', unit: '3/4"', listPrice: '', stock: '10' },
        { name: '', unit: '1"', listPrice: '', stock: '10' },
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
          maxWidth: '960px',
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
              Plumbing Brand Discounts &amp; Price List PDF Importer
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Set separate Purchase &amp; Selling Discounts per Brand, or upload a Brand PDF to auto-match &amp; add sizes to existing items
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
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'rules' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('rules')}
            >
              1. Brand Discount Rules
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'pdf' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('pdf')}
            >
              2. Upload Brand Price List PDF (AI)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'bulk' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('bulk')}
            >
              3. Bulk Manual Add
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
                Click to create CPVC Pipes, CPVC Fittings, CPVC Brass Fittings, uPVC Pipes, uPVC Fittings, SWR &amp; Valves automatically.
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
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="input-control"
                style={{ width: '165px', padding: '5px 8px', fontSize: '0.8rem' }}
                placeholder="+ Add Brand (e.g. Birla)"
                value={customBrandInput}
                onChange={(e) => setCustomBrandInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddBrandName();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddBrandName}
              >
                + Add Brand
              </button>
            </div>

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

        {/* TAB 1: BRAND-WISE SUB-CATEGORY DISCOUNT RULES */}
        {tab === 'rules' && categorySubs.length > 0 && (
          <>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                alignItems: 'center',
                padding: '10px 12px',
                background: 'var(--green-soft)',
                border: '1px solid var(--green-border)',
                borderRadius: '10px',
                marginBottom: '12px',
              }}
            >
              <strong style={{ fontSize: '0.84rem', color: 'var(--green-dark)', marginRight: '4px' }}>
                Editing Discounts For Brand:
              </strong>
              <button
                type="button"
                className={`btn btn-sm ${selectedBrand === '' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setSelectedBrand('')}
              >
                Default (All Brands)
              </button>
              {brandsList.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`btn btn-sm ${selectedBrand === b ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setSelectedBrand(b)}
                >
                  {b}
                </button>
              ))}
            </div>

            <div className="table-wrap" style={{ marginBottom: '14px' }}>
              <table className="data-table" style={{ minWidth: '720px' }}>
                <thead>
                  <tr>
                    <th>Sub-Category ({selectedBrand || 'Default'})</th>
                    <th>List Price Type</th>
                    <th>Purchase Disc %</th>
                    <th>Selling Disc %</th>
                    <th>Sample on ₹100 List</th>
                    <th>Apply to Items</th>
                  </tr>
                </thead>
                <tbody>
                  {categorySubs.map((sub) => {
                    const rule = getRuleFor(selectedCat, sub.name, selectedBrand);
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
                    const itemCount = products.filter((p) => {
                      if (p.category !== selectedCat || p.subCategory !== sub.name) return false;
                      if (!selectedBrand) return true;
                      return (
                        String(p.brand || '').toLowerCase() === selectedBrand.toLowerCase() ||
                        (Array.isArray(p.variants) &&
                          p.variants.some(
                            (v) =>
                              String(v.brand || '').toLowerCase() === selectedBrand.toLowerCase()
                          ))
                      );
                    }).length;

                    return (
                      <tr key={sub.id}>
                        <td>
                          <strong>{sub.label || sub.name}</strong>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            {itemCount} {selectedBrand || ''} product(s)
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
                                e.target.value === 'basic',
                                selectedBrand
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
                              updateRuleField(
                                selectedCat,
                                sub.name,
                                'purchaseDiscPct',
                                e.target.value,
                                selectedBrand
                              )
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
                              updateRuleField(
                                selectedCat,
                                sub.name,
                                'sellingDiscPct',
                                e.target.value,
                                selectedBrand
                              )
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
                            {applyingKey === sub.name
                              ? 'Updating...'
                              : `Recalc ${selectedBrand || 'All'}`}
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
                {savingRules ? 'Saving...' : 'Save Brand Discount Rules'}
              </button>
            </div>
          </>
        )}

        {/* TAB 2: UPLOAD BRAND PRICE LIST PDF (AI) */}
        {tab === 'pdf' && categorySubs.length > 0 && (
          <form onSubmit={handleSavePdfToCatalog}>
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                padding: '12px',
                marginBottom: '12px',
              }}
            >
              <div className="form-grid" style={{ marginBottom: '10px' }}>
                <div className="form-field">
                  <label>Brand Name *</label>
                  <select
                    className="select-control"
                    value={pdfBrand}
                    onChange={(e) => setPdfBrand(e.target.value)}
                  >
                    {brandsList.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Sub-Category *</label>
                  <select
                    className="select-control"
                    value={activePdfSub}
                    onChange={(e) => setPdfSubCat(e.target.value)}
                  >
                    {categorySubs.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.label || s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>{pdfBrand} Purchase Disc %</label>
                  <input
                    type="number"
                    min="0"
                    max="95"
                    step="any"
                    className="input-control"
                    value={pdfRule.purchaseDiscPct}
                    onChange={(e) =>
                      updateRuleField(
                        selectedCat,
                        activePdfSub,
                        'purchaseDiscPct',
                        e.target.value,
                        pdfBrand
                      )
                    }
                  />
                </div>
                <div className="form-field">
                  <label>{pdfBrand} Selling Disc %</label>
                  <input
                    type="number"
                    min="0"
                    max="95"
                    step="any"
                    className="input-control"
                    value={pdfRule.sellingDiscPct}
                    onChange={(e) =>
                      updateRuleField(
                        selectedCat,
                        activePdfSub,
                        'sellingDiscPct',
                        e.target.value,
                        pdfBrand
                      )
                    }
                  />
                </div>
                <div className="form-field">
                  <label>List Price Mode</label>
                  <select
                    className="select-control"
                    value={pdfRule.isBasicPlusGst ? 'basic' : 'mrp'}
                    onChange={(e) =>
                      updateRuleField(
                        selectedCat,
                        activePdfSub,
                        'isBasicPlusGst',
                        e.target.value === 'basic',
                        pdfBrand
                      )
                    }
                  >
                    <option value="mrp">Includes GST (MRP)</option>
                    <option value="basic">Basic Rate (+18% GST)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>PDF Section Filter (optional)</label>
                  <input
                    className="input-control"
                    placeholder="e.g., CPVC Fittings only (if PDF has many pages)"
                    value={pdfHint}
                    onChange={(e) => setPdfHint(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  AI matches items to your existing fittings automatically so photos &amp; details are shared across brands!
                </span>
                <label
                  className="btn btn-primary btn-sm"
                  style={{ cursor: readingPdf ? 'wait' : 'pointer' }}
                >
                  {readingPdf ? 'AI Reading Price List...' : `Upload ${pdfBrand} Price List PDF / Photo`}
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={handleUploadBrandPdf}
                    disabled={readingPdf}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
            </div>

            {pdfRows.length > 0 && (
              <>
                <div className="table-wrap" style={{ marginBottom: '12px' }}>
                  <table className="data-table" style={{ minWidth: '700px' }}>
                    <thead>
                      <tr>
                        <th>Attach to Existing Photo / New Item</th>
                        <th>Size</th>
                        <th>List ₹</th>
                        <th>Buy ₹ ({pdfRule.purchaseDiscPct}%)</th>
                        <th>Sell ₹ ({pdfRule.sellingDiscPct}%)</th>
                        <th>Stock</th>
                        <th>Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pdfRows.map((row, idx) => {
                        const listNum = Number(row.listPrice) || 0;
                        const buyRs = calcPriceFromList({
                          listPrice: listNum,
                          discPct: pdfRule.purchaseDiscPct,
                          isBasicPlusGst: pdfRule.isBasicPlusGst,
                          gstPct: pdfRule.gstPct,
                        });
                        const sellRs = calcPriceFromList({
                          listPrice: listNum,
                          discPct: pdfRule.sellingDiscPct,
                          isBasicPlusGst: pdfRule.isBasicPlusGst,
                          gstPct: pdfRule.gstPct,
                        });

                        return (
                          <tr key={row._id}>
                            <td>
                              <select
                                className="select-control"
                                style={{
                                  padding: '4px 6px',
                                  fontSize: '0.78rem',
                                  maxWidth: '220px',
                                  marginBottom: '4px',
                                  borderColor:
                                    row.matchedProductId !== '__NEW__'
                                      ? 'var(--green)'
                                      : 'var(--amber)',
                                }}
                                value={row.matchedProductId}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const picked = products.find((p) => p.id === val);
                                  setPdfRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            matchedProductId: val,
                                            fittingName: picked ? picked.name : r.fittingName,
                                          }
                                        : r
                                    )
                                  );
                                }}
                              >
                                <option value="__NEW__">+ Create New Product (Reuse by Name)</option>
                                {products
                                  .filter((p) => p.category === selectedCat)
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      Match Existing: {p.name}
                                    </option>
                                  ))}
                              </select>
                              {row.matchedProductId === '__NEW__' && (
                                <input
                                  className="input-control"
                                  style={{ padding: '4px 7px', fontSize: '0.8rem' }}
                                  value={row.fittingName}
                                  onChange={(e) =>
                                    setPdfRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, fittingName: e.target.value } : r
                                      )
                                    )
                                  }
                                />
                              )}
                            </td>
                            <td>
                              <input
                                className="input-control"
                                style={{ width: '80px', padding: '5px 7px', fontSize: '0.82rem' }}
                                value={row.unit}
                                onChange={(e) =>
                                  setPdfRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, unit: e.target.value } : r
                                    )
                                  )
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                className="input-control"
                                style={{ width: '84px', padding: '5px 7px', fontSize: '0.82rem', fontWeight: 700 }}
                                value={row.listPrice}
                                onChange={(e) =>
                                  setPdfRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, listPrice: e.target.value } : r
                                    )
                                  )
                                }
                              />
                            </td>
                            <td>{formatINR(buyRs)}</td>
                            <td>
                              <strong style={{ color: 'var(--green-dark)' }}>
                                {formatINR(sellRs)}
                              </strong>
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                className="input-control"
                                style={{ width: '64px', padding: '5px 7px', fontSize: '0.82rem' }}
                                value={row.stock}
                                onChange={(e) =>
                                  setPdfRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, stock: e.target.value } : r
                                    )
                                  )
                                }
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() =>
                                  setPdfRows((prev) => prev.filter((_, i) => i !== idx))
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

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingPdf}>
                    {savingPdf
                      ? 'Saving to Catalog...'
                      : `Save ${pdfRows.length} ${pdfBrand} Variant(s) to Store`}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 3: BULK MANUAL ADD PLUMBING ITEMS */}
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
              <div className="form-field" style={{ width: '140px' }}>
                <label>Brand *</label>
                <select
                  className="select-control"
                  value={bulkBrand}
                  onChange={(e) => setBulkBrand(e.target.value)}
                >
                  {brandsList.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field" style={{ flex: '1 1 180px' }}>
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
              <div className="form-field" style={{ width: '120px' }}>
                <label>Purchase Disc %</label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="any"
                  className="input-control"
                  value={bulkRule.purchaseDiscPct}
                  onChange={(e) =>
                    updateRuleField(
                      selectedCat,
                      activeBulkSub,
                      'purchaseDiscPct',
                      e.target.value,
                      bulkBrand
                    )
                  }
                />
              </div>
              <div className="form-field" style={{ width: '120px' }}>
                <label>Selling Disc %</label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="any"
                  className="input-control"
                  value={bulkRule.sellingDiscPct}
                  onChange={(e) =>
                    updateRuleField(
                      selectedCat,
                      activeBulkSub,
                      'sellingDiscPct',
                      e.target.value,
                      bulkBrand
                    )
                  }
                />
              </div>
              <div className="form-field" style={{ width: '160px' }}>
                <label>List Price Mode</label>
                <select
                  className="select-control"
                  value={bulkRule.isBasicPlusGst ? 'basic' : 'mrp'}
                  onChange={(e) =>
                    updateRuleField(
                      selectedCat,
                      activeBulkSub,
                      'isBasicPlusGst',
                      e.target.value === 'basic',
                      bulkBrand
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
                Rows with the same <strong>Item Name</strong> auto-group into 1 product with multiple sizes for <strong>{bulkBrand}</strong>!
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
                  placeholder={'CPVC Brass Elbow 90 Deg, 3/4", 215, 20\nCPVC Brass Tee, 3/4", 260, 15'}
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
                            placeholder='e.g., 3/4"'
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
                    { name: '', unit: '1/2"', listPrice: '', stock: '10' },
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
                  {savingBulk ? 'Saving to Cloud...' : `Save ${bulkBrand} Items`}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}