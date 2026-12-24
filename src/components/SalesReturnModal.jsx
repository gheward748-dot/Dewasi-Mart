import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

export default function SalesReturnModal({
  orders,
  onClose,
  onCreateReturn,
  showToast,
}) {
  const [billSearch, setBillSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [returnQtys, setReturnQtys] = useState({});
  const [refundMode, setRefundMode] = useState('Adjust against Udhaar');
  const [reason, setReason] = useState('Extra / Unused Material');
  const [restoreStock, setRestoreStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matchingBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    const valid = orders.filter((o) => o.status !== 'Cancelled' && (o.items || []).length > 0);
    if (!q) return valid.slice(0, 10);
    return valid
      .filter(
        (o) =>
          (o.id || '').toLowerCase().includes(q) ||
          (o.customer?.name || '').toLowerCase().includes(q) ||
          (o.customer?.phone || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [orders, billSearch]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const handleSelectOrder = (order) => {
    setSelectedOrderId(order.id);
    const initial = {};
    (order.items || []).forEach((_, idx) => {
      initial[idx] = 0;
    });
    setReturnQtys(initial);

    const hasDue =
      order.paidAmount !== undefined &&
      order.paidAmount !== null &&
      order.paidAmount !== '' &&
      Number(order.total) - Number(order.paidAmount) - Number(order.returnCreditApplied || 0) > 0;
    setRefundMode(hasDue ? 'Adjust against Udhaar' : 'Cash Refund');
  };

  const returnItems = useMemo(() => {
    if (!selectedOrder) return [];
    return (selectedOrder.items || [])
      .map((item, idx) => {
        const qty = Math.min(Number(item.quantity), Math.max(0, Number(returnQtys[idx]) || 0));
        if (qty <= 0) return null;
        return {
          productId: item.productId,
          ...(item.variantId ? { variantId: item.variantId } : {}),
          ...(item.category ? { category: item.category } : {}),
          name: item.name,
          unit: item.unit,
          price: Number(item.price) || 0,
          costPrice: Number(item.costPrice) || 0,
          quantity: qty,
        };
      })
      .filter(Boolean);
  }, [selectedOrder, returnQtys]);

  const returnTotal = useMemo(
    () => returnItems.reduce((s, i) => s + i.price * i.quantity, 0),
    [returnItems]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!selectedOrder) {
      setError('Please select the original bill first.');
      return;
    }
    if (returnItems.length === 0 || returnTotal <= 0) {
      setError('Enter return quantity for at least one item.');
      return;
    }

    setSaving(true);
    try {
      await onCreateReturn(
        {
          orderId: selectedOrder.id,
          customer: selectedOrder.customer || { name: 'Walk-in Customer', phone: '-' },
          items: returnItems,
          total: returnTotal,
          refundMode,
          reason: reason.trim(),
        },
        restoreStock
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save sales return.');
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
        zIndex: 80,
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
          maxWidth: '760px',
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
            <h2 style={{ fontSize: '1.2rem' }}>New Sales Return / Credit Note</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Restores returned items to inventory, adjusts Udhaar/Cash &amp; declines Karigar points
            </span>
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

        <form onSubmit={handleSubmit}>
          <div className="form-field" style={{ marginBottom: '12px' }}>
            <label>1. Find &amp; Select Original Bill</label>
            <input
              className="input-control"
              placeholder="Search Bill ID (e.g. DM-BILL-...), customer name, or phone..."
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              {matchingBills.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`btn btn-sm ${selectedOrderId === b.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handleSelectOrder(b)}
                  style={{ fontSize: '0.78rem' }}
                >
                  {b.id} &bull; {b.customer?.name} ({formatINR(b.total)})
                </button>
              ))}
            </div>
          </div>

          {selectedOrder && (
            <>
              <div className="table-wrap" style={{ marginBottom: '14px' }}>
                <table className="data-table" style={{ minWidth: '500px' }}>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Billed Qty</th>
                      <th>Rate</th>
                      <th>Return Qty</th>
                      <th>Credit Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedOrder.items || []).map((item, idx) => {
                      const rQty = Math.min(
                        Number(item.quantity),
                        Math.max(0, Number(returnQtys[idx]) || 0)
                      );
                      return (
                        <tr key={`${item.productId}-${idx}`}>
                          <td>
                            <strong>{item.name}</strong>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              {item.unit}
                            </div>
                          </td>
                          <td>{item.quantity}</td>
                          <td>{formatINR(item.price)}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              max={item.quantity}
                              className="input-control"
                              style={{ width: '76px', padding: '5px 8px' }}
                              value={returnQtys[idx] ?? 0}
                              onChange={(e) =>
                                setReturnQtys((prev) => ({ ...prev, [idx]: e.target.value }))
                              }
                            />
                          </td>
                          <td>
                            <strong>{formatINR(rQty * Number(item.price))}</strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="form-grid" style={{ marginBottom: '14px' }}>
                <div className="form-field">
                  <label>Refund / Adjustment Mode</label>
                  <select
                    className="select-control"
                    value={refundMode}
                    onChange={(e) => setRefundMode(e.target.value)}
                  >
                    <option value="Adjust against Udhaar">Adjust against Udhaar (Reduce Due)</option>
                    <option value="Cash Refund">Cash Refund (Deduct from Cash Book)</option>
                    <option value="UPI / Bank Refund">UPI / Bank Refund (Deduct from Bank)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Return Reason</label>
                  <input
                    className="input-control"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                <div className="form-field full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="checkbox"
                      checked={restoreStock}
                      onChange={(e) => setRestoreStock(e.target.checked)}
                    />
                    Restore returned item quantities back into inventory stock
                  </label>
                </div>
              </div>
            </>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: '12px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Total Return Value</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--green-dark)' }}>
                {formatINR(returnTotal)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || returnTotal <= 0}>
                {saving ? 'Saving...' : 'Save Sales Return'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}