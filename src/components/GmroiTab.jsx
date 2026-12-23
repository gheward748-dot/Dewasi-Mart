import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { calculateGmroiInsights, toLocalYmd } from '../utils/gmroi';

function formatRsExGst(val) {
  if (val === null || val === undefined) return 'not enough data';
  return formatINR(val);
}

function buildComparisonText(cur, prev, unitSuffix = '', isCurrency = false) {
  if (cur === null || cur === undefined) return 'Current period: not enough data';
  if (prev === null || prev === undefined) return 'Previous period: not enough data';
  const diff = cur - prev;
  const sign = diff > 0 ? '+' : '';
  const diffDisplay = isCurrency
    ? `${diff < 0 ? '-' : '+'}${formatINR(Math.abs(diff))}`
    : `${sign}${diff.toFixed(2)}${unitSuffix}`;
  if (prev === 0) return `${diffDisplay} vs previous period`;
  const pct = ((diff / Math.abs(prev)) * 100).toFixed(1);
  return `${diffDisplay} (${diff >= 0 ? '+' : ''}${pct}%) vs previous period`;
}

export default function GmroiTab({
  products = [],
  categoriesList = [],
  orders = [],
  returns = [],
  inventorySnapshots = [],
  onBulkSetCategoryGst,
  showToast,
}) {
  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
  const defaultStartYmd = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toLocalYmd(d);
  }, []);

  const [preset, setPreset] = useState('30d');
  const [startDate, setStartDate] = useState(defaultStartYmd);
  const [endDate, setEndDate] = useState(todayYmd);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [itemFilter, setItemFilter] = useState('All');

  const [showGstTool, setShowGstTool] = useState(false);
  const [gstTargetCat, setGstTargetCat] = useState(categoriesList[0]?.name || 'Paints');
  const [gstTargetRate, setGstTargetRate] = useState('18');
  const [savingGst, setSavingGst] = useState(false);

  const applyPreset = (key) => {
    setPreset(key);
    const now = new Date();
    const end = toLocalYmd(now);
    const start = new Date(now);
    if (key === '7d') start.setDate(now.getDate() - 6);
    else if (key === '30d') start.setDate(now.getDate() - 29);
    else if (key === '90d') start.setDate(now.getDate() - 89);
    else if (key === 'month') start.setDate(1);
    setStartDate(toLocalYmd(start));
    setEndDate(end);
  };

  const itemsForDropdown = useMemo(() => {
    return products
      .filter((p) => categoryFilter === 'All' || p.category === categoryFilter)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, categoryFilter]);

  const result = useMemo(
    () =>
      calculateGmroiInsights({
        products,
        orders,
        returns,
        snapshots: inventorySnapshots,
        startDate,
        endDate,
        category: categoryFilter,
        productId: itemFilter,
        todayYmd,
      }),
    [products, orders, returns, inventorySnapshots, startDate, endDate, categoryFilter, itemFilter, todayYmd]
  );

  const { current, previous, bounds, categoryBreakdown } = result;

  const handleBulkGstApply = async (e) => {
    e.preventDefault();
    const rate = Number(gstTargetRate);
    if (Number.isNaN(rate) || rate < 0 || rate > 28) {
      showToast('Select a valid GST rate.');
      return;
    }
    setSavingGst(true);
    try {
      await onBulkSetCategoryGst(gstTargetCat, rate);
      setShowGstTool(false);
    } finally {
      setSavingGst(false);
    }
  };

  return (
    <div>
      {/* Filter Bar (Date, Category, Item) + Quick GST Setup */}
      <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: '90d', label: 'Last 90 Days' },
              { id: 'month', label: 'This Month' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${preset === p.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => applyPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowGstTool(!showGstTool)}
          >
            {showGstTool ? 'Close GST Setup' : 'Bulk Set GST % by Category'}
          </button>
        </div>

        <div className="form-grid">
          <div className="form-field">
            <label>From Date</label>
            <input
              type="date"
              className="input-control"
              value={startDate}
              max={endDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
            />
          </div>
          <div className="form-field">
            <label>To Date</label>
            <input
              type="date"
              className="input-control"
              value={endDate}
              min={startDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
            />
          </div>
          <div className="form-field">
            <label>Category Filter</label>
            <select
              className="select-control"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setItemFilter('All');
              }}
            >
              <option value="All">All Categories</option>
              {categoriesList.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>Item Filter</label>
            <select
              className="select-control"
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
            >
              <option value="All">All Items ({itemsForDropdown.length})</option>
              {itemsForDropdown.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Comparing <strong>{startDate} to {endDate}</strong> ({bounds.days} days) vs previous{' '}
          <strong>{bounds.prevStartYmd} to {bounds.prevEndYmd}</strong> &bull; Profit calculated{' '}
          <strong>without GST</strong>.
        </div>

        {showGstTool && (
          <form
            onSubmit={handleBulkGstApply}
            style={{
              marginTop: '14px',
              padding: '12px',
              borderRadius: '8px',
              background: 'var(--surface)',
              border: '1px solid var(--green)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              alignItems: 'flex-end',
            }}
          >
            <div className="form-field" style={{ flex: '1 1 180px' }}>
              <label>Category</label>
              <select
                className="select-control"
                value={gstTargetCat}
                onChange={(e) => setGstTargetCat(e.target.value)}
              >
                {categoriesList.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field" style={{ width: '130px' }}>
              <label>Inclusive GST %</label>
              <select
                className="select-control"
                value={gstTargetRate}
                onChange={(e) => setGstTargetRate(e.target.value)}
              >
                <option value="0">0% (Exempt)</option>
                <option value="5">5% GST</option>
                <option value="12">12% GST</option>
                <option value="18">18% GST</option>
                <option value="28">28% GST</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingGst}>
              {savingGst ? 'Updating...' : 'Apply GST % to All Items in Category'}
            </button>
          </form>
        )}
      </div>

      {/* Missing Data Notice (when "not enough data") */}
      {(current.missingItems.length > 0 || current.inventoryBasis === 'no_historical_snapshot') && (
        <div className="alert alert-info" style={{ marginBottom: '16px' }}>
          {current.inventoryBasis === 'no_historical_snapshot' ? (
            <div>
              <strong>Past closed dates need inventory snapshots:</strong> Daily stock snapshots start
              recording today. Pick a range ending today ({todayYmd}) to see live GMROI.
            </div>
          ) : (
            <div>
              <strong>Missing Purchase Cost or GST % on {current.missingItems.length} item(s):</strong>{' '}
              Showing &ldquo;not enough data&rdquo; instead of guessing. Set Purchase Price &amp; GST %
              in <strong>3. Products</strong> or use <strong>Bulk Set GST % by Category</strong> above:
              <div style={{ marginTop: '6px', fontSize: '0.8rem' }}>
                {current.missingItems.slice(0, 8).map((m) => (
                  <div key={m.id}>
                    &bull; <strong>{m.name}</strong>:{' '}
                    {[m.missingCost ? 'Missing Purchase Cost' : null, m.missingGst ? 'Missing GST %' : null]
                      .filter(Boolean)
                      .join(' & ')}
                  </div>
                ))}
                {current.missingItems.length > 8 && (
                  <div>...and {current.missingItems.length - 8} more item(s).</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Primary GMROI Metric Card */}
      <div
        className="card-box"
        style={{
          marginBottom: '16px',
          borderColor: current.valid ? 'var(--green)' : 'var(--border)',
          background: current.valid ? 'var(--green-soft)' : '#ffffff',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start' }}>
          <div>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--green-dark)', textTransform: 'uppercase' }}>
              GMROI (Gross Margin Return on Inventory Investment)
            </span>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: current.valid ? 'var(--green-dark)' : 'var(--text-muted)', margin: '4px 0' }}>
              {current.gmroi !== null ? `${current.gmroi.toFixed(2)}x` : 'not enough data'}
            </div>
            {current.gmroi !== null && (
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text)' }}>
                ₹{current.gmroi.toFixed(2)} gross profit earned per ₹1.00 invested in stock
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right' }}>
            <span className={`status-pill ${current.gmroi !== null && previous.gmroi !== null && current.gmroi >= previous.gmroi ? 'status-ok' : 'status-low'}`}>
              {buildComparisonText(current.gmroi, previous.gmroi, 'x', false)}
            </span>
            {current.inventoryBasis === 'live_stock' && current.valid && (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                Basis: Live Stock Cost (daily snapshots started today)
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(21,128,61,0.18)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          <div>
            <strong>Formula:</strong> Gross Margin (without GST) &divide; Average Inventory Cost (without GST)
          </div>
          <div style={{ marginTop: '3px' }}>
            <strong>Simple Meaning:</strong> Shows how much gross profit your shop makes for every rupee
            locked in inventory during the selected period. Higher is better.
          </div>
        </div>
      </div>

      {/* Supporting Ex-GST Metric Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '14px',
          marginBottom: '18px',
        }}
      >
        <div className="card-box" style={{ padding: '16px' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Gross Margin (without GST)
          </span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--green-dark)', margin: '4px 0' }}>
            {formatRsExGst(current.grossMarginExGst)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
            {buildComparisonText(current.grossMarginExGst, previous.grossMarginExGst, '', true)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
            <strong>Formula:</strong> Net Sales (ex-GST) &minus; Cost of Goods Sold (ex-GST)
            <br />
            <strong>Meaning:</strong> Real trading profit left after paying for the goods sold, excluding GST.
          </div>
        </div>

        <div className="card-box" style={{ padding: '16px' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Average Inventory Cost (without GST)
          </span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, margin: '4px 0' }}>
            {formatRsExGst(current.avgInventoryExGst)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
            {buildComparisonText(current.avgInventoryExGst, previous.avgInventoryExGst, '', true)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
            <strong>Formula:</strong> (Opening Stock Cost + Closing Stock Cost) &divide; 2 (ex-GST)
            <br />
            <strong>Meaning:</strong> Average money tied up in your shop&apos;s stock at purchase cost.
          </div>
        </div>

        <div className="card-box" style={{ padding: '16px' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Net Sales (without GST)
          </span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, margin: '4px 0' }}>
            {formatRsExGst(current.netSalesExGst)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
            {buildComparisonText(current.netSalesExGst, previous.netSalesExGst, '', true)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
            <strong>Formula:</strong> (Sales &minus; Discounts &minus; Returns) &divide; (1 + GST%)
            <br />
            <strong>Meaning:</strong> Your actual business revenue before adding/keeping government GST.
          </div>
        </div>
      </div>

      {/* Category-Wise GMROI Breakdown */}
      {categoryBreakdown.length > 0 && (
        <div className="card-box">
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
            Category-Wise GMROI Breakdown
          </h3>
          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: '540px' }}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Net Sales (ex-GST)</th>
                  <th>Gross Margin (ex-GST)</th>
                  <th>Inventory Cost (ex-GST)</th>
                  <th>GMROI</th>
                </tr>
              </thead>
              <tbody>
                {categoryBreakdown.map((row) => (
                  <tr key={row.name}>
                    <td><strong>{row.name}</strong></td>
                    <td>{row.salesExGst !== null ? formatINR(row.salesExGst) : 'not enough data'}</td>
                    <td>{row.grossMarginExGst !== null ? formatINR(row.grossMarginExGst) : 'not enough data'}</td>
                    <td>{row.avgInventoryExGst !== null ? formatINR(row.avgInventoryExGst) : 'not enough data'}</td>
                    <td>
                      {row.gmroi !== null ? (
                        <span className={`status-pill ${row.gmroi >= 0.5 ? 'status-ok' : 'status-low'}`}>
                          {row.gmroi.toFixed(2)}x
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          not enough data
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}