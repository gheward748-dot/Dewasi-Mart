import React, { useEffect, useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

const CALC_DEFAULTS_KEY = 'dewasi_mart_paint_calc_defaults_v1';

const DEFAULT_VALUES = {
  inBillPct: '7',
  cashDiscPct: '3.5',
  gstPct: '18',
  cnPct: '5',
  perLtrCn: '6',
  litres: '20',
};

function loadDefaults() {
  try {
    const raw = localStorage.getItem(CALC_DEFAULTS_KEY);
    if (!raw) return DEFAULT_VALUES;
    return { ...DEFAULT_VALUES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VALUES;
  }
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatExactRs(n) {
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0)}`;
}

export default function PaintCalculatorModal({
  products = [],
  isEditingProduct = false,
  onUseInProductForm,
  onSaveToProduct,
  onClose,
  showToast,
}) {
  const saved = useMemo(() => loadDefaults(), []);

  const [dpl, setDpl] = useState('');
  const [dplMode, setDplMode] = useState('pack'); // 'pack' | 'perLitre'
  const [inBillPct, setInBillPct] = useState(saved.inBillPct);
  const [cashDiscPct, setCashDiscPct] = useState(saved.cashDiscPct);
  const [gstPct, setGstPct] = useState(saved.gstPct);
  const [cnPct, setCnPct] = useState(saved.cnPct);
  const [perLtrCn, setPerLtrCn] = useState(saved.perLtrCn);
  const [litres, setLitres] = useState(saved.litres);

  const [targetProductId, setTargetProductId] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Remember percentages for quick consecutive calculations
  useEffect(() => {
    try {
      localStorage.setItem(
        CALC_DEFAULTS_KEY,
        JSON.stringify({ inBillPct, cashDiscPct, gstPct, cnPct, perLtrCn, litres })
      );
    } catch {
      // ignore storage errors
    }
  }, [inBillPct, cashDiscPct, gstPct, cnPct, perLtrCn, litres]);

  const calc = useMemo(() => {
    const rawDpl = Math.max(0, Number(dpl) || 0);
    const ltr = Math.max(0, Number(litres) || 0);
    const packDpl = dplMode === 'perLitre' ? round2(rawDpl * (ltr || 1)) : rawDpl;

    const ibPct = Math.max(0, Number(inBillPct) || 0);
    const inBillAmt = round2((packDpl * ibPct) / 100);
    const gsrValue = round2(packDpl - inBillAmt);

    const cdPct = Math.max(0, Number(cashDiscPct) || 0);
    const cashDiscAmt = round2((gsrValue * cdPct) / 100);
    const taxableValue = round2(gsrValue - cashDiscAmt);

    const gPct = Math.max(0, Number(gstPct) || 0);
    const gstAmt = round2((taxableValue * gPct) / 100);
    const gstPaid = round2(taxableValue + gstAmt);

    const cPct = Math.max(0, Number(cnPct) || 0);
    const cnPctAmt = round2((gsrValue * cPct) / 100);

    const plCn = Math.max(0, Number(perLtrCn) || 0);
    const perLtrCnAmt = round2(plCn * ltr);

    const finalPrice = round2(Math.max(0, gstPaid - cnPctAmt - perLtrCnAmt));
    const perLitreFinal = ltr > 0 ? round2(finalPrice / ltr) : finalPrice;
    const exGstLanding = round2(Math.max(0, taxableValue - cnPctAmt - perLtrCnAmt));

    return {
      packDpl,
      inBillAmt,
      gsrValue,
      cashDiscAmt,
      taxableValue,
      gstAmt,
      gstPaid,
      cnPctAmt,
      perLtrCnAmt,
      finalPrice,
      roundedFinal: Math.round(finalPrice),
      perLitreFinal,
      exGstLanding,
    };
  }, [dpl, dplMode, inBillPct, cashDiscPct, gstPct, cnPct, perLtrCn, litres]);

  const matchingProducts = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    const paintsFirst = [...products].sort((a, b) =>
      a.category === 'Paints' && b.category !== 'Paints' ? -1 : 1
    );
    if (!q) return paintsFirst.slice(0, 20);
    return paintsFirst
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [products, targetSearch]);

  const handleSaveDirectlyToProduct = async () => {
    const prod = products.find((p) => p.id === targetProductId);
    if (!prod) {
      showToast('Select a product first.');
      return;
    }
    if (calc.roundedFinal <= 0) {
      showToast('Enter a valid DPL first.');
      return;
    }
    setSavingProduct(true);
    try {
      await onSaveToProduct(prod, calc.roundedFinal);
    } finally {
      setSavingProduct(false);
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
          maxWidth: '820px',
          maxHeight: '93vh',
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
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.22rem' }}>Paint Purchase Price Calculator</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              DPL &rarr; In-Bill % (GSR) &rarr; Cash Disc % &rarr; +GST % &rarr; −CN % &amp; Per-Ltr CN
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '18px',
            alignItems: 'start',
          }}
        >
          {/* LEFT: INPUTS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${dplMode === 'pack' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setDplMode('pack')}
              >
                DPL is for Full Pack
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dplMode === 'perLitre' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setDplMode('perLitre')}
              >
                DPL is Per Litre
              </button>
            </div>

            <div className="form-field">
              <label>
                {dplMode === 'perLitre' ? 'DPL Rate Per Litre (₹) *' : 'DPL (Dealer Price List) (₹) *'}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                className="input-control"
                style={{ fontWeight: 700, fontSize: '1rem', borderColor: 'var(--green)' }}
                placeholder="e.g., 1000"
                value={dpl}
                onChange={(e) => setDpl(e.target.value)}
                autoFocus
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="form-field">
                <label>In-Bill Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={inBillPct}
                  onChange={(e) => setInBillPct(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Cash Discount (% on GSR)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={cashDiscPct}
                  onChange={(e) => setCashDiscPct(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>GST (%)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={gstPct}
                  onChange={(e) => setGstPct(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>CN Percentage (% on GSR)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={cnPct}
                  onChange={(e) => setCnPct(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Per Litre CN (₹ / Ltr)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={perLtrCn}
                  onChange={(e) => setPerLtrCn(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Pack Size (Litres)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="input-control"
                  value={litres}
                  onChange={(e) => setLitres(e.target.value)}
                />
              </div>
            </div>

            {/* Quick Pack Litres Buttons */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Quick Pack:</span>
              {['1', '4', '10', '20'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`btn btn-sm ${litres === sz ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={() => setLitres(sz)}
                >
                  {sz} Ltr
                </button>
              ))}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.76rem' }}
                onClick={() => {
                  setDpl('1000');
                  setDplMode('pack');
                  setInBillPct('7');
                  setCashDiscPct('3.5');
                  setGstPct('18');
                  setCnPct('5');
                  setPerLtrCn('6');
                  setLitres('20');
                }}
              >
                Load Example
              </button>
            </div>
          </div>

          {/* RIGHT: STEP-BY-STEP BREAKDOWN + RESULT */}
          <div
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
            }}
          >
            <strong style={{ fontSize: '0.96rem', display: 'block', marginBottom: '10px' }}>
              Step-by-Step Calculation
            </strong>

            <table className="specs-table" style={{ marginTop: 0, fontSize: '0.84rem' }}>
              <tbody>
                <tr>
                  <td>DPL (Pack Base)</td>
                  <td><strong>{formatExactRs(calc.packDpl)}</strong></td>
                </tr>
                <tr>
                  <td>(−) In-Bill Discount ({inBillPct || 0}%)</td>
                  <td style={{ color: 'var(--danger)' }}>− {formatExactRs(calc.inBillAmt)}</td>
                </tr>
                <tr style={{ background: '#ffffff' }}>
                  <td><strong>GSR Value</strong></td>
                  <td><strong>{formatExactRs(calc.gsrValue)}</strong></td>
                </tr>
                <tr>
                  <td>(−) Cash Discount ({cashDiscPct || 0}% on GSR)</td>
                  <td style={{ color: 'var(--danger)' }}>− {formatExactRs(calc.cashDiscAmt)}</td>
                </tr>
                <tr>
                  <td>Taxable Value</td>
                  <td>{formatExactRs(calc.taxableValue)}</td>
                </tr>
                <tr>
                  <td>(+) GST ({gstPct || 0}%)</td>
                  <td>+ {formatExactRs(calc.gstAmt)}</td>
                </tr>
                <tr style={{ background: '#ffffff' }}>
                  <td><strong>GST Paid (Invoice Value)</strong></td>
                  <td><strong>{formatExactRs(calc.gstPaid)}</strong></td>
                </tr>
                <tr>
                  <td>(−) CN ({cnPct || 0}% on GSR)</td>
                  <td style={{ color: 'var(--green-dark)' }}>− {formatExactRs(calc.cnPctAmt)}</td>
                </tr>
                <tr>
                  <td>(−) Per Ltr CN (₹{perLtrCn || 0} &times; {litres || 0} Ltr)</td>
                  <td style={{ color: 'var(--green-dark)' }}>− {formatExactRs(calc.perLtrCnAmt)}</td>
                </tr>
              </tbody>
            </table>

            <div
              style={{
                marginTop: '12px',
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'var(--green-soft)',
                border: '1px solid var(--green-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--green-dark)' }}>
                  FINAL PURCHASE PRICE
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Per Ltr: <strong>{formatExactRs(calc.perLitreFinal)}</strong>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                  Ex-GST (if claiming ITC): {formatExactRs(calc.exGstLanding)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ fontSize: '1.45rem', color: 'var(--green-dark)' }}>
                  {formatExactRs(calc.finalPrice)}
                </strong>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Rounded: <strong>{formatINR(calc.roundedFinal)}</strong>
                </div>
              </div>
            </div>

            {/* Apply directly inside Open Product Form OR Save to Catalog Product */}
            {isEditingProduct && onUseInProductForm ? (
              <button
                type="button"
                className="btn btn-primary btn-full"
                style={{ marginTop: '12px' }}
                disabled={calc.roundedFinal <= 0}
                onClick={() => onUseInProductForm(calc.roundedFinal)}
              >
                Use {formatINR(calc.roundedFinal)} in Product Purchase Price
              </button>
            ) : (
              products.length > 0 &&
              onSaveToProduct && (
                <div
                  style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <strong style={{ fontSize: '0.82rem' }}>
                    Save {formatINR(calc.roundedFinal)} Directly to a Product in Store:
                  </strong>
                  <input
                    className="input-control"
                    style={{ padding: '6px 9px', fontSize: '0.82rem' }}
                    placeholder="Filter product list..."
                    value={targetSearch}
                    onChange={(e) => setTargetSearch(e.target.value)}
                  />
                  <select
                    className="select-control"
                    style={{ fontSize: '0.82rem' }}
                    value={targetProductId}
                    onChange={(e) => setTargetProductId(e.target.value)}
                  >
                    <option value="">-- Choose Product to Update Cost --</option>
                    {matchingProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unit}) — Current Cost: {p.purchasePrice ? formatINR(p.purchasePrice) : 'Not set'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm btn-full"
                    disabled={savingProduct || !targetProductId || calc.roundedFinal <= 0}
                    onClick={handleSaveDirectlyToProduct}
                  >
                    {savingProduct
                      ? 'Saving Cost...'
                      : `Save ${formatINR(calc.roundedFinal)} as Purchase Price`}
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}