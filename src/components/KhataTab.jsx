import React, { useMemo, useState } from 'react';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR } from '../context/StoreContext';
import { CloseIcon } from './Icons';

export default function KhataTab({
  orders,
  onRecordPayments,
  onOpenBill,
  onOpenQr,
  showToast,
}) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('due'); // 'due' | 'all'
  const [expandedKey, setExpandedKey] = useState(null);
  const [payModalCustomer, setPayModalCustomer] = useState(null);

  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNote, setPayNote] = useState('');
  const [targetBillId, setTargetBillId] = useState('AUTO');
  const [savingPay, setSavingPay] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);

  const customerAccounts = useMemo(() => {
    const map = {};
    orders.forEach((o) => {
      if (o.status === 'Cancelled') return;
      const hasPaidField =
        o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
      const isKhataBill =
        hasPaidField ||
        o.paymentMethod === 'Udhaar / Credit' ||
        o.source === 'Shop Counter' ||
        (o.paymentHistory && o.paymentHistory.length > 0);
      if (!isKhataBill) return;

      const cleanPhone = String(o.customer?.phone || '').replace(/\D/g, '');
      const custName = (o.customer?.name || 'Walk-in Customer').trim();
      const key =
        cleanPhone.length >= 10
          ? `phone-${cleanPhone.slice(-10)}`
          : `name-${custName.toLowerCase()}`;

      if (!map[key]) {
        map[key] = {
          key,
          name: custName,
          phone: cleanPhone.length >= 10 ? cleanPhone.slice(-10) : o.customer?.phone || '-',
          village: o.customer?.village || '',
          totalBilled: 0,
          totalPaid: 0,
          totalDue: 0,
          bills: [],
          payments: [],
        };
      }

      const billTotal = Math.max(0, Number(o.total) || 0);
      const billPaid = hasPaidField ? Math.max(0, Number(o.paidAmount) || 0) : 0;
      const billDue = Math.max(0, billTotal - billPaid);

      map[key].totalBilled += billTotal;
      map[key].totalPaid += Math.min(billTotal, billPaid);
      map[key].totalDue += billDue;
      map[key].bills.push({
        ...o,
        billTotal,
        billPaid,
        billDue,
      });

      (o.paymentHistory || []).forEach((p) => {
        map[key].payments.push({ ...p, orderId: o.id });
      });
    });

    return Object.values(map)
      .map((acc) => ({
        ...acc,
        bills: acc.bills.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
        payments: acc.payments.sort((a, b) => new Date(b.date) - new Date(a.date)),
      }))
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [orders]);

  const totalMarketUdhaar = useMemo(
    () => customerAccounts.reduce((s, c) => s + c.totalDue, 0),
    [customerAccounts]
  );

  const visibleAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customerAccounts.filter((c) => {
      const modeOk = filterMode === 'all' || c.totalDue > 0;
      const qOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.village.toLowerCase().includes(q);
      return modeOk && qOk;
    });
  }, [customerAccounts, search, filterMode]);

  const openReceivePayment = (acc) => {
    setPayModalCustomer(acc);
    setPayAmount(String(acc.totalDue));
    setPayMethod('Cash');
    setPayNote('');
    setTargetBillId('AUTO');
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!payModalCustomer) return;

    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      showToast('Enter a valid payment amount greater than ₹0.');
      return;
    }
    if (amt > payModalCustomer.totalDue) {
      showToast(`Amount cannot exceed customer's total due (${formatINR(payModalCustomer.totalDue)}).`);
      return;
    }

    const unpaidBills = payModalCustomer.bills.filter((b) => b.billDue > 0);
    let billsToPay = unpaidBills;
    if (targetBillId !== 'AUTO') {
      const specific = unpaidBills.find((b) => b.id === targetBillId);
      if (!specific) {
        showToast('Selected bill has no pending due.');
        return;
      }
      if (amt > specific.billDue) {
        showToast(
          `Selected bill ${specific.id} only has ${formatINR(specific.billDue)} due. Choose "Auto" to spread across multiple bills.`
        );
        return;
      }
      billsToPay = [specific];
    }

    let remaining = amt;
    const nowIso = new Date().toISOString();
    const updates = [];

    billsToPay.forEach((bill, idx) => {
      if (remaining <= 0) return;
      const applied = Math.min(remaining, bill.billDue);
      if (applied <= 0) return;

      const newPaid = bill.billPaid + applied;
      const entry = {
        id: `PAY-${Date.now()}-${idx}`,
        amount: applied,
        method: payMethod,
        date: nowIso,
        note: payNote.trim(),
      };
      updates.push({
        orderId: bill.id,
        paidAmount: newPaid,
        paymentHistory: [...(bill.paymentHistory || []), entry],
      });
      remaining -= applied;
    });

    setSavingPay(true);
    try {
      await onRecordPayments(updates);
      setLastReceipt({
        name: payModalCustomer.name,
        phone: payModalCustomer.phone,
        paid: amt,
        method: payMethod,
        remainingDue: Math.max(0, payModalCustomer.totalDue - amt),
      });
      setPayModalCustomer(null);
    } catch (err) {
      console.error('Khata payment error:', err);
      showToast(err.message || 'Could not record payment.');
    } finally {
      setSavingPay(false);
    }
  };

  const sendWhatsAppReminder = (acc) => {
    const cleanPhone = String(acc.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('This customer does not have a valid 10-digit WhatsApp number.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const unpaidLines = acc.bills
      .filter((b) => b.billDue > 0)
      .map(
        (b) =>
          `• ${b.id} (${new Date(b.createdAt).toLocaleDateString('en-IN')}): Due ${formatINR(
            b.billDue
          )}`
      )
      .join('\n');

    const msg = [
      `Namaste ${acc.name},`,
      `Gentle payment reminder from *DEWASI MART (Jojawar)*:`,
      ``,
      unpaidLines,
      ``,
      `*Total Balance Due: ${formatINR(acc.totalDue)}*`,
      ``,
      `Pay via UPI (8875616577@okbizaxis) or Cash. For help call +91 ${STORE_CONTACT_PLACEHOLDERS.phone}. Thank you!`,
    ].join('\n');

    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const sendWhatsAppReceipt = (receipt) => {
    const cleanPhone = String(receipt.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('Customer phone number is missing.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = [
      `Namaste ${receipt.name},`,
      `Payment received at *DEWASI MART (Jojawar)*:`,
      `Received: *${formatINR(receipt.paid)}* (${receipt.method})`,
      `Remaining Balance Due: *${formatINR(receipt.remainingDue)}*`,
      ``,
      `Thank you for your payment!`,
    ].join('\n');

    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div>
      {lastReceipt && (
        <div
          className="alert alert-success"
          style={{
            marginBottom: '16px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <span>
            Received <strong>{formatINR(lastReceipt.paid)}</strong> from{' '}
            <strong>{lastReceipt.name}</strong> ({lastReceipt.method}). Remaining Due:{' '}
            <strong>{formatINR(lastReceipt.remainingDue)}</strong>
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => sendWhatsAppReceipt(lastReceipt)}
            >
              Send Receipt on WhatsApp
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setLastReceipt(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <input
            type="text"
            className="input-control"
            style={{ flex: '1 1 240px' }}
            placeholder="Search customer name, phone, or village in Khata..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'due' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('due')}
          >
            Unpaid Udhaar Only
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('all')}
          >
            All Khata Customers ({customerAccounts.length})
          </button>
        </div>
        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            fontSize: '0.84rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>Showing {visibleAccounts.length} customer account(s)</span>
          <span>
            Total Pending Market Udhaar:{' '}
            <strong style={{ color: 'var(--danger)' }}>{formatINR(totalMarketUdhaar)}</strong>
          </span>
        </div>
      </div>

      {visibleAccounts.length === 0 ? (
        <div className="card-box" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          {filterMode === 'due'
            ? 'No pending Udhaar balances right now!'
            : 'No Khata / Counter bills recorded yet.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {visibleAccounts.map((acc) => {
            const isOpen = expandedKey === acc.key;
            return (
              <div key={acc.key} className="card-box" style={{ padding: '16px' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{acc.name}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Phone: <strong>{acc.phone}</strong>
                      {acc.village ? ` • ${acc.village}` : ''} &bull; {acc.bills.length} bill(s)
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: '2px' }}>
                      Total Billed: {formatINR(acc.totalBilled)} | Paid: {formatINR(acc.totalPaid)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                    <div style={{ textAlign: 'right', marginRight: '8px' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        BALANCE DUE
                      </div>
                      <strong
                        style={{
                          fontSize: '1.15rem',
                          color: acc.totalDue > 0 ? 'var(--danger)' : 'var(--green-dark)',
                        }}
                      >
                        {formatINR(acc.totalDue)}
                      </strong>
                    </div>

                    {acc.totalDue > 0 && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openReceivePayment(acc)}
                        >
                          + Receive Payment
                        </button>
                        {onOpenQr && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenQr(acc.totalDue, `Udhaar ${acc.name}`)}
                            title="Generate fixed-amount UPI QR for this balance"
                          >
                            QR
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => sendWhatsAppReminder(acc)}
                        >
                          Remind WhatsApp
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setExpandedKey(isOpen ? null : acc.key)}
                    >
                      {isOpen ? 'Hide Details ▲' : 'View Bills & History ▼'}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div
                    style={{
                      marginTop: '14px',
                      paddingTop: '14px',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <strong style={{ fontSize: '0.86rem', display: 'block', marginBottom: '8px' }}>
                      Customer Bills
                    </strong>
                    <div className="table-wrap" style={{ marginBottom: '12px' }}>
                      <table className="data-table" style={{ minWidth: '500px' }}>
                        <thead>
                          <tr>
                            <th>Bill ID</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Paid</th>
                            <th>Due</th>
                            <th>Open</th>
                          </tr>
                        </thead>
                        <tbody>
                          {acc.bills.map((b) => (
                            <tr key={b.id}>
                              <td><strong>{b.id}</strong></td>
                              <td>{new Date(b.createdAt).toLocaleDateString('en-IN')}</td>
                              <td>{formatINR(b.billTotal)}</td>
                              <td>{formatINR(b.billPaid)}</td>
                              <td>
                                <span className={`status-pill ${b.billDue > 0 ? 'status-out' : 'status-ok'}`}>
                                  {formatINR(b.billDue)}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onOpenBill(b.id)}
                                >
                                  Bill / PDF
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {acc.payments.length > 0 && (
                      <>
                        <strong style={{ fontSize: '0.86rem', display: 'block', marginBottom: '6px' }}>
                          Recorded Payments History
                        </strong>
                        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                          {acc.payments.map((p) => (
                            <li key={p.id}>
                              <strong>{formatINR(p.amount)}</strong> via {p.method} on{' '}
                              {new Date(p.date).toLocaleString('en-IN')} (Bill: {p.orderId})
                              {p.note ? ` — "${p.note}"` : ''}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {payModalCustomer && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(16, 24, 20, 0.55)',
            zIndex: 75,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
          }}
          onClick={() => setPayModalCustomer(null)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '460px', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.15rem' }}>Receive Udhaar Payment</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPayModalCustomer(null)}
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="alert alert-info" style={{ marginBottom: '14px' }}>
              Customer: <strong>{payModalCustomer.name}</strong> ({payModalCustomer.phone})
              <br />
              Total Pending Due: <strong>{formatINR(payModalCustomer.totalDue)}</strong>
            </div>

            <form onSubmit={handleSavePayment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-field">
                <label>Amount Received (₹) *</label>
                <input
                  type="number"
                  min="1"
                  max={payModalCustomer.totalDue}
                  className="input-control"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label>Apply Payment To</label>
                <select
                  className="select-control"
                  value={targetBillId}
                  onChange={(e) => setTargetBillId(e.target.value)}
                >
                  <option value="AUTO">Auto (Oldest Unpaid Bills First)</option>
                  {payModalCustomer.bills
                    .filter((b) => b.billDue > 0)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id} (Due: {formatINR(b.billDue)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="form-field">
                <label>Payment Mode</label>
                <select
                  className="select-control"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI / PhonePe / GPay">UPI / PhonePe / GPay</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div className="form-field">
                <label>Note (optional)</label>
                <input
                  className="input-control"
                  placeholder="e.g., Paid at shop counter"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={savingPay}>
                  {savingPay ? 'Recording...' : 'Save Payment'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayModalCustomer(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
