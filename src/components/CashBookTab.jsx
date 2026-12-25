import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import SalesReturnModal from './SalesReturnModal';

export default function CashBookTab({
  products,
  orders,
  purchases,
  returns,
  expenses,
  onSaveExpense,
  onDeleteExpense,
  onCreatePurchase,
  onUpdatePurchasePayment,
  onDeletePurchase,
  onCreateReturn,
  onDeleteReturn,
  requireOwnerAuth,
  showToast,
}) {
  const [subTab, setSubTab] = useState('cashbook');
  const [dateFilter, setDateFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('All');
  const [showReturnModal, setShowReturnModal] = useState(false);

  const [showExpForm, setShowExpForm] = useState(false);
  const [expType, setExpType] = useState('Expense');
  const [expCategory, setExpCategory] = useState('Shop Expense');
  const [expMode, setExpMode] = useState('Cash');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const [showPurForm, setShowPurForm] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoice, setSupplierInvoice] = useState('');
  const [purSearch, setPurSearch] = useState('');
  const [purItems, setPurItems] = useState([]);
  const [purPayMode, setPurPayMode] = useState('Cash');
  const [purPaid, setPurPaid] = useState('');
  const [purAddStock, setPurAddStock] = useState(true);
  const [purNote, setPurNote] = useState('');
  const [savingPur, setSavingPur] = useState(false);

  const isBankMode = (str = '') => {
    const s = String(str).toLowerCase();
    return s.includes('upi') || s.includes('bank') || s.includes('gpay') || s.includes('phonepe');
  };

  const cashEntries = useMemo(() => {
    const list = [];

    orders.forEach((o) => {
      if (o.status === 'Cancelled') return;
      const hasSplit = o.cashPaid !== undefined || o.upiPaid !== undefined;
      if (hasSplit) {
        const cAmt = Math.max(0, Number(o.cashPaid) || 0);
        const uAmt = Math.max(0, Number(o.upiPaid) || 0);
        if (cAmt > 0) {
          list.push({
            id: `CB-ORD-C-${o.id}`,
            date: o.createdAt,
            ref: o.id,
            category: 'Sales Inflow',
            particulars: `Bill Cash — ${o.customer?.name || 'Customer'}`,
            mode: 'Cash',
            inflow: cAmt,
            outflow: 0,
          });
        }
        if (uAmt > 0) {
          list.push({
            id: `CB-ORD-U-${o.id}`,
            date: o.createdAt,
            ref: o.id,
            category: 'Sales Inflow',
            particulars: `Bill UPI/Bank — ${o.customer?.name || 'Customer'}`,
            mode: 'UPI / Bank',
            inflow: uAmt,
            outflow: 0,
          });
        }
      } else {
        const hasPaidField =
          o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
        const totalPaid = hasPaidField ? Math.max(0, Number(o.paidAmount) || 0) : 0;
        const historySum = (o.paymentHistory || []).reduce(
          (s, p) => s + (Number(p.amount) || 0),
          0
        );
        const initialPaid = Math.max(0, totalPaid - historySum);
        if (initialPaid > 0) {
          list.push({
            id: `CB-ORD-${o.id}`,
            date: o.createdAt,
            ref: o.id,
            category: 'Sales Inflow',
            particulars: `Bill Payment — ${o.customer?.name || 'Customer'}`,
            mode: isBankMode(o.paymentMethod) ? 'UPI / Bank' : 'Cash',
            inflow: initialPaid,
            outflow: 0,
          });
        }
      }

      (o.paymentHistory || []).forEach((p, idx) => {
        const hasPaymentSplit = p.cashAmount !== undefined || p.upiAmount !== undefined;
        if (hasPaymentSplit) {
          const pCash = Math.max(0, Number(p.cashAmount) || 0);
          const pUpi = Math.max(0, Number(p.upiAmount) || 0);
          if (pCash > 0) {
            list.push({
              id: `CB-PAY-C-${o.id}-${idx}`,
              date: p.date,
              ref: o.id,
              category: 'Udhaar Recovery',
              particulars: `Khata Cash — ${o.customer?.name || 'Customer'}${p.note ? ` (${p.note})` : ''}`,
              mode: 'Cash',
              inflow: pCash,
              outflow: 0,
            });
          }
          if (pUpi > 0) {
            list.push({
              id: `CB-PAY-U-${o.id}-${idx}`,
              date: p.date,
              ref: o.id,
              category: 'Udhaar Recovery',
              particulars: `Khata UPI/Bank — ${o.customer?.name || 'Customer'}${p.note ? ` (${p.note})` : ''}`,
              mode: 'UPI / Bank',
              inflow: pUpi,
              outflow: 0,
            });
          }
        } else if ((Number(p.amount) || 0) > 0) {
          list.push({
            id: `CB-PAY-${o.id}-${idx}`,
            date: p.date,
            ref: o.id,
            category: 'Udhaar Recovery',
            particulars: `Khata Payment — ${o.customer?.name || 'Customer'}${p.note ? ` (${p.note})` : ''}`,
            mode: isBankMode(p.method) ? 'UPI / Bank' : 'Cash',
            inflow: Number(p.amount),
            outflow: 0,
          });
        }
      });
    });

    purchases.forEach((pur) => {
      const paid = Math.max(0, Number(pur.paidAmount) || 0);
      if (paid > 0) {
        list.push({
          id: `CB-PUR-${pur.id}`,
          date: pur.createdAt,
          ref: pur.id,
          category: 'Stock Purchase',
          particulars: `Supplier: ${pur.supplierName}${pur.invoiceNo ? ` (Inv: ${pur.invoiceNo})` : ''}`,
          mode: isBankMode(pur.paymentMethod) ? 'UPI / Bank' : 'Cash',
          inflow: 0,
          outflow: paid,
        });
      }
    });

    returns.forEach((ret) => {
      if (ret.refundMode === 'Cash Refund' || ret.refundMode === 'UPI / Bank Refund') {
        list.push({
          id: `CB-RET-${ret.id}`,
          date: ret.createdAt,
          ref: ret.id,
          category: 'Sales Return Refund',
          particulars: `Refund to ${ret.customer?.name || 'Customer'} (${ret.orderId})`,
          mode: ret.refundMode === 'UPI / Bank Refund' ? 'UPI / Bank' : 'Cash',
          inflow: 0,
          outflow: Number(ret.total) || 0,
        });
      }
    });

    expenses.forEach((exp) => {
      const amt = Math.max(0, Number(exp.amount) || 0);
      if (amt <= 0) return;
      if (exp.type === 'Bank Deposit') {
        list.push({
          id: `CB-EXP-OUT-${exp.id}`,
          rawExpenseId: exp.id,
          date: exp.createdAt,
          ref: exp.id,
          category: 'Bank Deposit',
          particulars: `Cash Deposited to Bank${exp.note ? ` — ${exp.note}` : ''}`,
          mode: 'Cash',
          inflow: 0,
          outflow: amt,
        });
        list.push({
          id: `CB-EXP-IN-${exp.id}`,
          date: exp.createdAt,
          ref: exp.id,
          category: 'Bank Deposit',
          particulars: `Bank Deposit Received${exp.note ? ` — ${exp.note}` : ''}`,
          mode: 'UPI / Bank',
          inflow: amt,
          outflow: 0,
        });
      } else if (exp.type === 'Cash In') {
        list.push({
          id: `CB-EXP-${exp.id}`,
          rawExpenseId: exp.id,
          date: exp.createdAt,
          ref: exp.id,
          category: exp.category || 'Cash In',
          particulars: exp.note || 'Cash Added to Shop Drawer',
          mode: exp.mode === 'UPI / Bank' ? 'UPI / Bank' : 'Cash',
          inflow: amt,
          outflow: 0,
        });
      } else {
        list.push({
          id: `CB-EXP-${exp.id}`,
          rawExpenseId: exp.id,
          date: exp.createdAt,
          ref: exp.id,
          category: exp.category || exp.type,
          particulars: exp.note || exp.type,
          mode: exp.mode === 'UPI / Bank' ? 'UPI / Bank' : 'Cash',
          inflow: 0,
          outflow: amt,
        });
      }
    });

    return list.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [orders, purchases, returns, expenses]);

  const cashMetrics = useMemo(() => {
    let cashInHand = 0;
    let bankBalance = 0;
    cashEntries.forEach((e) => {
      const delta = e.inflow - e.outflow;
      if (e.mode === 'UPI / Bank') bankBalance += delta;
      else cashInHand += delta;
    });
    const supplierPayables = purchases.reduce(
      (s, p) => s + Math.max(0, (Number(p.total) || 0) - (Number(p.paidAmount) || 0)),
      0
    );
    return {
      cashInHand,
      bankBalance,
      totalLiquid: cashInHand + bankBalance,
      supplierPayables,
    };
  }, [cashEntries, purchases]);

  const visibleEntries = useMemo(() => {
    return cashEntries.filter((e) => {
      const modeOk = modeFilter === 'All' || e.mode === modeFilter;
      if (!modeOk) return false;
      if (!dateFilter) return true;
      const d = new Date(e.date);
      const localYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return localYmd === dateFilter;
    });
  }, [cashEntries, dateFilter, modeFilter]);

  const visibleTotals = useMemo(
    () =>
      visibleEntries.reduce(
        (acc, e) => ({
          inflow: acc.inflow + e.inflow,
          outflow: acc.outflow + e.outflow,
        }),
        { inflow: 0, outflow: 0 }
      ),
    [visibleEntries]
  );

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const amt = Math.round(Number(expAmount) || 0);
    if (amt <= 0) {
      showToast('Enter a valid positive amount.');
      return;
    }
    setSavingExp(true);
    try {
      await onSaveExpense({
        type: expType,
        category: expCategory,
        mode: expType === 'Bank Deposit' ? 'Cash' : expMode,
        amount: amt,
        note: expNote.trim(),
      });
      setExpAmount('');
      setExpNote('');
      setShowExpForm(false);
    } finally {
      setSavingExp(false);
    }
  };

  const matchingCatalogForPurchase = useMemo(() => {
    const q = purSearch.trim().toLowerCase();
    const filtered = !q
      ? products.slice(0, 6)
      : products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.sku || '').toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (Array.isArray(p.variants) &&
              p.variants.some((v) => (v.unit || '').toLowerCase().includes(q)))
        );

    const expanded = [];
    filtered.forEach((p) => {
      const variants = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.unit)
        : [];
      if (variants.length > 0) {
        variants.forEach((v) => {
          expanded.push({
            ...p,
            _variant: v,
            _optionKey: `${p.id}__${v.id}`,
            _displayUnit: v.unit,
            _displayStock: Number(v.stock ?? p.stock ?? 0),
            _displayCost: Number(
              v.purchasePrice || p.purchasePrice || Math.round(Number(v.price || p.price) * 0.8)
            ),
          });
        });
      } else {
        expanded.push({
          ...p,
          _variant: null,
          _optionKey: p.id,
          _displayUnit: p.unit,
          _displayStock: Number(p.stock || 0),
          _displayCost: Number(p.purchasePrice || Math.round(Number(p.price) * 0.8)),
        });
      }
    });
    return expanded.slice(0, 12);
  }, [products, purSearch]);

  const addPurchaseItem = (entry) => {
    const normVarId = entry._variant ? entry._variant.id : null;
    setPurItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === entry.id && (i.variantId || null) === normVarId
      );
      if (idx !== -1) {
        return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: entry.id,
          variantId: normVarId,
          name: entry.name,
          unit: entry._displayUnit || entry.unit,
          costPrice: entry._displayCost,
          quantity: 1,
        },
      ];
    });
    setPurSearch('');
  };

  const purTotal = useMemo(
    () =>
      purItems.reduce(
        (s, i) => s + Math.max(0, Number(i.costPrice) || 0) * Math.max(1, Number(i.quantity) || 1),
        0
      ),
    [purItems]
  );

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    if (!supplierName.trim()) {
      showToast('Enter supplier / distributor name.');
      return;
    }
    if (purItems.length === 0 || purTotal <= 0) {
      showToast('Add at least one item with valid purchase cost.');
      return;
    }
    const paidNum = purPaid === '' ? purTotal : Math.max(0, Number(purPaid) || 0);
    setSavingPur(true);
    try {
      await onCreatePurchase(
        {
          supplierName: supplierName.trim(),
          invoiceNo: supplierInvoice.trim(),
          items: purItems.map((i) => ({
            productId: i.productId,
            ...(i.variantId ? { variantId: i.variantId } : {}),
            name: i.name,
            unit: i.unit,
            costPrice: Math.max(0, Number(i.costPrice) || 0),
            quantity: Math.max(1, Number(i.quantity) || 1),
          })),
          total: purTotal,
          paidAmount: Math.min(purTotal, paidNum),
          paymentMethod: purPayMode,
          note: purNote.trim(),
        },
        purAddStock
      );
      setSupplierName('');
      setSupplierInvoice('');
      setPurItems([]);
      setPurPaid('');
      setPurNote('');
      setShowPurForm(false);
    } finally {
      setSavingPur(false);
    }
  };

  const handlePaySupplier = (pur) => {
    const due = Math.max(0, (Number(pur.total) || 0) - (Number(pur.paidAmount) || 0));
    const entered = window.prompt(
      `Supplier: ${pur.supplierName}\nPending Supplier Due: ${formatINR(due)}\nEnter payment amount made (₹):`,
      String(due)
    );
    if (entered === null) return;
    const amt = Math.round(Number(entered) || 0);
    if (amt <= 0 || amt > due) {
      showToast('Enter a valid amount up to the pending supplier due.');
      return;
    }
    onUpdatePurchasePayment(pur.id, (Number(pur.paidAmount) || 0) + amt);
  };

  return (
    <div>
      <div className="admin-stats" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <span>Cash In Hand (Drawer)</span>
          <strong style={{ color: cashMetrics.cashInHand >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
            {formatINR(cashMetrics.cashInHand)}
          </strong>
        </div>
        <div className="stat-card">
          <span>UPI / Bank Balance</span>
          <strong style={{ color: 'var(--green-dark)' }}>{formatINR(cashMetrics.bankBalance)}</strong>
        </div>
        <div className="stat-card">
          <span>Total Cash + Bank</span>
          <strong>{formatINR(cashMetrics.totalLiquid)}</strong>
        </div>
        <div className="stat-card">
          <span>Supplier Payables</span>
          <strong style={{ color: cashMetrics.supplierPayables > 0 ? 'var(--danger)' : 'var(--text)' }}>
            {formatINR(cashMetrics.supplierPayables)}
          </strong>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${subTab === 'cashbook' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('cashbook')}
          >
            Cash Book &amp; Day Book
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subTab === 'purchases' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('purchases')}
          >
            Purchases &amp; Stock In ({purchases.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subTab === 'returns' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('returns')}
          >
            Sales Returns ({returns.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {subTab === 'cashbook' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowExpForm(!showExpForm)}
            >
              {showExpForm ? 'Close Form' : '+ Add Expense / Cash Entry'}
            </button>
          )}
          {subTab === 'purchases' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowPurForm(!showPurForm)}
            >
              {showPurForm ? 'Close Form' : '+ New Supplier Purchase'}
            </button>
          )}
          {subTab === 'returns' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                requireOwnerAuth('Record Sales Return', () => setShowReturnModal(true))
              }
            >
              + New Sales Return (Locked)
            </button>
          )}
        </div>
      </div>

      {subTab === 'cashbook' && (
        <>
          {showExpForm && (
            <form
              onSubmit={handleSaveExpense}
              className="card-box"
              style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
            >
              <h3 style={{ fontSize: '1.05rem', marginBottom: '12px' }}>
                Add Cash Book / Expense Entry
              </h3>
              <div className="form-grid">
                <div className="form-field">
                  <label>Entry Type</label>
                  <select
                    className="select-control"
                    value={expType}
                    onChange={(e) => setExpType(e.target.value)}
                  >
                    <option value="Expense">Shop Expense (Outflow -)</option>
                    <option value="Cash In">Opening / Cash Added (Inflow +)</option>
                    <option value="Bank Deposit">Deposit Cash to Bank (Cash - / Bank +)</option>
                    <option value="Owner Drawing">Owner Withdrawal (Outflow -)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Category</label>
                  <select
                    className="select-control"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                  >
                    <option value="Shop Expense">Shop Expense (Tea / Misc)</option>
                    <option value="Rent & Electricity">Rent &amp; Electricity</option>
                    <option value="Staff Salary">Staff Salary / Labour</option>
                    <option value="Transport / Tempo">Transport / Tempo Freight</option>
                    <option value="Opening Cash">Opening Cash / Capital</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                {expType !== 'Bank Deposit' && (
                  <div className="form-field">
                    <label>Mode</label>
                    <select
                      className="select-control"
                      value={expMode}
                      onChange={(e) => setExpMode(e.target.value)}
                    >
                      <option value="Cash">Cash (Shop Drawer)</option>
                      <option value="UPI / Bank">UPI / Bank Account</option>
                    </select>
                  </div>
                )}
                <div className="form-field">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    className="input-control"
                    placeholder="Amount ₹"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-field full">
                  <label>Description / Note</label>
                  <input
                    className="input-control"
                    placeholder="e.g., Shop electricity bill, Tempo unloading"
                    value={expNote}
                    onChange={(e) => setExpNote(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingExp}>
                  {savingExp ? 'Saving...' : 'Save Entry'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowExpForm(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>Day Book Date:</label>
                <input
                  type="date"
                  className="input-control"
                  style={{ width: 'auto', padding: '6px 10px' }}
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const d = new Date();
                    setDateFilter(
                      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
                        d.getDate()
                      ).padStart(2, '0')}`
                    );
                  }}
                >
                  Today
                </button>
              </div>

              <select
                className="select-control"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
              >
                <option value="All">All Modes (Cash + UPI/Bank)</option>
                <option value="Cash">Cash Drawer Only</option>
                <option value="UPI / Bank">UPI / Bank Only</option>
              </select>

              {(dateFilter || modeFilter !== 'All') && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setDateFilter('');
                    setModeFilter('All');
                  }}
                >
                  Show All Dates
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', marginTop: '10px', fontSize: '0.84rem' }}>
              <span>
                Inflow (+): <strong style={{ color: 'var(--green-dark)' }}>{formatINR(visibleTotals.inflow)}</strong>
              </span>
              <span>
                Outflow (-): <strong style={{ color: 'var(--danger)' }}>{formatINR(visibleTotals.outflow)}</strong>
              </span>
              <span>
                Net Change: <strong>{formatINR(visibleTotals.inflow - visibleTotals.outflow)}</strong>
              </span>
            </div>
          </div>

          <div className="table-wrap">
            {visibleEntries.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No cash or bank transactions found for this filter.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date / Time</th>
                    <th>Category &amp; Ref</th>
                    <th>Particulars</th>
                    <th>Mode</th>
                    <th>In (+)</th>
                    <th>Out (-)</th>
                    <th>Del</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((e) => (
                    <tr key={e.id}>
                      <td>{new Date(e.date).toLocaleString('en-IN')}</td>
                      <td>
                        <strong>{e.category}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>{e.ref}</div>
                      </td>
                      <td>{e.particulars}</td>
                      <td>
                        <span className="status-pill status-ok">{e.mode}</span>
                      </td>
                      <td style={{ color: 'var(--green-dark)', fontWeight: 700 }}>
                        {e.inflow > 0 ? `+ ${formatINR(e.inflow)}` : '-'}
                      </td>
                      <td style={{ color: 'var(--danger)', fontWeight: 700 }}>
                        {e.outflow > 0 ? `- ${formatINR(e.outflow)}` : '-'}
                      </td>
                      <td>
                        {e.rawExpenseId ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              requireOwnerAuth('Delete Cash Book Entry', () => {
                                if (window.confirm('Delete this cash book entry?')) {
                                  onDeleteExpense(e.rawExpenseId);
                                }
                              })
                            }
                          >
                            Del
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>Auto</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {subTab === 'purchases' && (
        <>
          {showPurForm && (
            <form
              onSubmit={handleSavePurchase}
              className="card-box"
              style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
            >
              <h3 style={{ fontSize: '1.05rem', marginBottom: '12px' }}>
                Record Supplier Purchase (Adds Stock &amp; Purchase Rate)
              </h3>
              <div className="form-grid" style={{ marginBottom: '12px' }}>
                <div className="form-field">
                  <label>Supplier / Distributor Name *</label>
                  <input
                    className="input-control"
                    placeholder="e.g., Jodhpur Paint Agency"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label>Supplier Invoice No. (optional)</label>
                  <input
                    className="input-control"
                    placeholder="e.g., INV-4412"
                    value={supplierInvoice}
                    onChange={(e) => setSupplierInvoice(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <input
                  className="input-control"
                  placeholder="Search catalog product or size to add to purchase..."
                  value={purSearch}
                  onChange={(e) => setPurSearch(e.target.value)}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                  {matchingCatalogForPurchase.map((entry) => (
                    <button
                      key={entry._optionKey}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => addPurchaseItem(entry)}
                      style={{ fontSize: '0.78rem' }}
                    >
                      + {entry.name} ({entry._displayUnit}) &bull; Stock: {entry._displayStock}
                    </button>
                  ))}
                </div>
              </div>

              {purItems.length > 0 && (
                <div className="table-wrap" style={{ marginBottom: '12px' }}>
                  <table className="data-table" style={{ minWidth: '500px' }}>
                    <thead>
                      <tr>
                        <th>Item &amp; Size</th>
                        <th>Purchase Rate (₹)</th>
                        <th>Qty Bought</th>
                        <th>Amount</th>
                        <th>Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purItems.map((item, idx) => (
                        <tr key={`${item.productId}__${item.variantId || 'base'}`}>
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
                              style={{ width: '96px', padding: '5px 8px' }}
                              value={item.costPrice}
                              onChange={(e) =>
                                setPurItems((prev) =>
                                  prev.map((x, k) =>
                                    k === idx ? { ...x, costPrice: e.target.value } : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="1"
                              className="input-control"
                              style={{ width: '74px', padding: '5px 8px' }}
                              value={item.quantity}
                              onChange={(e) =>
                                setPurItems((prev) =>
                                  prev.map((x, k) =>
                                    k === idx ? { ...x, quantity: e.target.value } : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td>
                            <strong>
                              {formatINR(
                                (Number(item.costPrice) || 0) * Math.max(1, Number(item.quantity) || 1)
                              )}
                            </strong>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                setPurItems((prev) => prev.filter((_, k) => k !== idx))
                              }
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

              <div className="form-grid" style={{ marginBottom: '12px' }}>
                <div className="form-field">
                  <label>Payment Mode</label>
                  <select
                    className="select-control"
                    value={purPayMode}
                    onChange={(e) => setPurPayMode(e.target.value)}
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI / Bank">UPI / Bank Transfer</option>
                    <option value="Credit">Supplier Credit (Udhaar)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Amount Paid Now (₹) — Total: {formatINR(purTotal)}</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder={`Leave blank for full ${purTotal}`}
                    value={purPaid}
                    onChange={(e) => setPurPaid(e.target.value)}
                  />
                </div>
                <div className="form-field full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="checkbox"
                      checked={purAddStock}
                      onChange={(e) => setPurAddStock(e.target.checked)}
                    />
                    Add bought quantities to inventory &amp; update each product&apos;s Purchase Price
                  </label>
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-sm" disabled={savingPur}>
                {savingPur ? 'Saving Purchase...' : `Save Purchase (${formatINR(purTotal)})`}
              </button>
            </form>
          )}

          <div className="table-wrap">
            {purchases.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No supplier purchases recorded yet. Click <strong>+ New Supplier Purchase</strong> above!
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Purchase ID</th>
                    <th>Supplier</th>
                    <th>Items</th>
                    <th>Total / Due</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((pur) => {
                    const due = Math.max(0, (Number(pur.total) || 0) - (Number(pur.paidAmount) || 0));
                    return (
                      <tr key={pur.id}>
                        <td>
                          <strong>{pur.id}</strong>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {new Date(pur.createdAt).toLocaleDateString('en-IN')}
                          </div>
                        </td>
                        <td>
                          <strong>{pur.supplierName}</strong>
                          {pur.invoiceNo && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              Inv: {pur.invoiceNo}
                            </div>
                          )}
                        </td>
                        <td>
                          {(pur.items || []).map((i, idx) => (
                            <div key={idx} style={{ fontSize: '0.8rem' }}>
                              {i.name} {i.unit ? `(${i.unit})` : ''} &times; {i.quantity} (@{formatINR(i.costPrice)})
                            </div>
                          ))}
                        </td>
                        <td>
                          <strong>{formatINR(pur.total)}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            Paid: {formatINR(pur.paidAmount || 0)}
                          </div>
                          {due > 0 && (
                            <span className="status-pill status-out">Payable: {formatINR(due)}</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            {due > 0 && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handlePaySupplier(pur)}
                              >
                                Pay Due
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                requireOwnerAuth('Delete Purchase Record', () => {
                                  if (window.confirm(`Delete purchase ${pur.id}?`)) {
                                    onDeletePurchase(pur.id);
                                  }
                                })
                              }
                            >
                              Del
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
        </>
      )}

      {subTab === 'returns' && (
        <div className="table-wrap">
          {returns.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No sales returns recorded yet. Click <strong>+ New Sales Return</strong> to accept returned items.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Return ID</th>
                  <th>Bill &amp; Customer</th>
                  <th>Returned Items</th>
                  <th>Refund / Mode</th>
                  <th>Del</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.id}</strong>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {new Date(r.createdAt).toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td>
                      <strong>{r.customer?.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Bill: {r.orderId} &bull; {r.reason}
                      </div>
                    </td>
                    <td>
                      {(r.items || []).map((i, idx) => (
                        <div key={idx} style={{ fontSize: '0.8rem' }}>
                          {i.name} {i.unit ? `(${i.unit})` : ''} &times; {i.quantity}
                        </div>
                      ))}
                    </td>
                    <td>
                      <strong>{formatINR(r.total)}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {r.refundMode}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() =>
                          requireOwnerAuth('Delete Sales Return', () => {
                            if (window.confirm(`Delete sales return ${r.id}?`)) {
                              onDeleteReturn(r.id);
                            }
                          })
                        }
                      >
                        Del
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {showReturnModal && (
        <SalesReturnModal
          orders={orders}
          onClose={() => setShowReturnModal(false)}
          onCreateReturn={onCreateReturn}
          showToast={showToast}
        />
      )}
    </div>
  );
}