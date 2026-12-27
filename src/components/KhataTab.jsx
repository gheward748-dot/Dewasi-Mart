import React, { useMemo, useState } from 'react';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR } from '../context/StoreContext';
import {
  copyBillImageAndOpenWhatsApp,
  downloadLedgerPdf,
  shareBillPdf,
  shareLedgerPdf,
} from '../services/billPdf';
import { CloseIcon } from './Icons';

export default function KhataTab({
  orders,
  returns = [],
  onRecordPayments,
  onOpenBill,
  onOpenQr,
  showToast,
}) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('due');
  const [expandedKey, setExpandedKey] = useState(null);
  const [payModalCustomer, setPayModalCustomer] = useState(null);

  const [payCash, setPayCash] = useState('');
  const [payUpi, setPayUpi] = useState('');
  const [payNote, setPayNote] = useState('');
  const [targetBillId, setTargetBillId] = useState('AUTO');
  const [savingPay, setSavingPay] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);

  const customerAccounts = useMemo(() => {
    const map = {};

    const getCustomerKey = (cust) => {
      const cleanPhone = String(cust?.phone || '').replace(/\D/g, '');
      const custName = (cust?.name || 'Walk-in Customer').trim();
      return cleanPhone.length >= 10
        ? `phone-${cleanPhone.slice(-10)}`
        : `name-${custName.toLowerCase()}`;
    };

    const ensureAccount = (cust) => {
      const cleanPhone = String(cust?.phone || '').replace(/\D/g, '');
      const custName = (cust?.name || 'Walk-in Customer').trim();
      const key = getCustomerKey(cust);
      if (!map[key]) {
        map[key] = {
          key,
          name: custName,
          phone: cleanPhone.length >= 10 ? cleanPhone.slice(-10) : cust?.phone || '-',
          village: cust?.village || '',
          totalBilled: 0,
          totalPaid: 0,
          totalReturned: 0,
          totalDue: 0,
          bills: [],
          rawEvents: [],
        };
      }
      return map[key];
    };

    orders.forEach((o) => {
      if (o.status === 'Cancelled') return;
      const hasPaidField =
        o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
      const isKhataBill =
        hasPaidField ||
        o.paymentMethod === 'Udhaar / Credit' ||
        o.paymentMethod === 'Payment Pending' ||
        o.source === 'Shop Counter' ||
        Number(o.returnCreditApplied || 0) > 0 ||
        (o.paymentHistory && o.paymentHistory.length > 0);
      if (!isKhataBill) return;

      const acc = ensureAccount(o.customer);
      const billTotal = Math.max(0, Number(o.total) || 0);
      const billPaid = hasPaidField ? Math.max(0, Number(o.paidAmount) || 0) : 0;
      const billReturnCredit = Math.max(0, Number(o.returnCreditApplied) || 0);
      const rawDue = Math.max(0, billTotal - billPaid - billReturnCredit);
      const billDue = rawDue < 0.5 ? 0 : Math.round(rawDue);

      acc.totalBilled += billTotal;
      acc.totalPaid += Math.min(billTotal, billPaid);
      acc.totalReturned += billReturnCredit;
      acc.totalDue += billDue;
      acc.bills.push({
        ...o,
        billTotal,
        billPaid,
        billReturnCredit,
        billDue,
      });

      acc.rawEvents.push({
        date: o.createdAt,
        ref: o.id,
        particulars: `${o.source === 'Shop Counter' ? 'Counter Bill' : 'Order'} (${(o.items || []).length} items)`,
        debit: billTotal,
        credit: 0,
      });

      const historySum = (o.paymentHistory || []).reduce(
        (s, p) => s + (Number(p.amount) || 0),
        0
      );
      const initialPaid = Math.max(0, billPaid - historySum);
      if (initialPaid > 0) {
        acc.rawEvents.push({
          date: o.createdAt,
          ref: o.id,
          particulars: `Paid at Billing (${o.paymentMethod || 'Cash'})`,
          debit: 0,
          credit: initialPaid,
        });
      }

      (o.paymentHistory || []).forEach((p) => {
        acc.rawEvents.push({
          date: p.date,
          ref: o.id,
          particulars: `Payment Received (${p.method})${p.note ? ' - ' + p.note : ''}`,
          debit: 0,
          credit: Number(p.amount) || 0,
        });
      });
    });

    returns.forEach((ret) => {
      if (ret.refundMode !== 'Adjust against Udhaar') return;
      const key = getCustomerKey(ret.customer);
      if (!map[key]) return;
      map[key].rawEvents.push({
        date: ret.createdAt,
        ref: ret.id,
        particulars: `Sales Return Credit (${ret.orderId || ''})${ret.reason ? ' - ' + ret.reason : ''}`,
        debit: 0,
        credit: Number(ret.total) || 0,
      });
    });

    return Object.values(map)
      .map((acc) => {
        const sortedEvents = [...acc.rawEvents].sort(
          (a, b) => new Date(a.date) - new Date(b.date)
        );
        let running = 0;
        const ledgerEntries = sortedEvents.map((ev) => {
          running = Math.max(0, running + ev.debit - ev.credit);
          if (running < 0.5) running = 0;
          return { ...ev, runningBalance: Math.round(running) };
        });

        return {
          ...acc,
          totalDue: Math.round(acc.totalDue),
          bills: acc.bills.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
          ledgerEntries,
        };
      })
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [orders, returns]);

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
    setPayCash('');
    setPayUpi('');
    setPayNote('');
    setTargetBillId('AUTO');
  };

  const totalEntering = Math.round((Number(payCash) || 0) + (Number(payUpi) || 0));

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!payModalCustomer) return;

    const cashAmt = Math.max(0, Math.round(Number(payCash) || 0));
    const upiAmt = Math.max(0, Math.round(Number(payUpi) || 0));
    const totalAmt = cashAmt + upiAmt;
    const dueRounded = Math.round(payModalCustomer.totalDue);

    if (totalAmt <= 0) {
      showToast('Enter Cash or UPI amount greater than ₹0.');
      return;
    }
    if (totalAmt > dueRounded) {
      showToast(
        `Total (${formatINR(totalAmt)}) cannot exceed customer's due (${formatINR(dueRounded)}).`
      );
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
      if (totalAmt > specific.billDue) {
        showToast(
          `Bill ${specific.id} only has ${formatINR(specific.billDue)} due. Choose "Auto" to spread across bills.`
        );
        return;
      }
      billsToPay = [specific];
    }

    let remCash = cashAmt;
    let remUpi = upiAmt;
    const nowIso = new Date().toISOString();
    const updates = [];

    billsToPay.forEach((bill, idx) => {
      const totalRem = remCash + remUpi;
      if (totalRem <= 0) return;

      const appliedTotal = Math.min(totalRem, bill.billDue);
      if (appliedTotal <= 0) return;

      const appliedCash = Math.min(remCash, appliedTotal);
      const appliedUpi = Math.min(remUpi, appliedTotal - appliedCash);
      remCash -= appliedCash;
      remUpi -= appliedUpi;

      const methodStr =
        appliedCash > 0 && appliedUpi > 0
          ? 'Cash + UPI'
          : appliedUpi > 0
          ? 'UPI / PhonePe / GPay'
          : 'Cash';

      // Settle exact billTotal (avoiding leftover paisa decimals) when paying full displayed due
      const exactSettleTarget = Math.max(0, bill.billTotal - bill.billReturnCredit);
      const newPaid =
        appliedTotal >= bill.billDue
          ? exactSettleTarget
          : bill.billPaid + appliedTotal;

      const entry = {
        id: `PAY-${Date.now()}-${idx}`,
        amount: appliedTotal,
        cashAmount: appliedCash,
        upiAmount: appliedUpi,
        method: methodStr,
        date: nowIso,
        note: payNote.trim(),
      };
      updates.push({
        orderId: bill.id,
        paidAmount: newPaid,
        paymentHistory: [...(bill.paymentHistory || []), entry],
      });
    });

    const summaryMethod =
      cashAmt > 0 && upiAmt > 0
        ? `Cash ${formatINR(cashAmt)} + UPI ${formatINR(upiAmt)}`
        : upiAmt > 0
        ? 'UPI / PhonePe / GPay'
        : 'Cash';

    setSavingPay(true);
    try {
      await onRecordPayments(updates);
      setLastReceipt({
        name: payModalCustomer.name,
        phone: payModalCustomer.phone,
        paid: totalAmt,
        method: summaryMethod,
        remainingDue: Math.max(0, dueRounded - totalAmt),
      });
      setPayModalCustomer(null);
    } catch (err) {
      console.error('Khata payment error:', err);
      showToast(err.message || 'Could not record payment.');
    } finally {
      setSavingPay(false);
    }
  };

  const buildReminderMessage = (acc) => {
    const unpaidLines = acc.bills
      .filter((b) => b.billDue > 0)
      .map(
        (b) =>
          `• ${b.id} (${new Date(b.createdAt).toLocaleDateString('en-IN')}): Due ${formatINR(
            b.billDue
          )}`
      )
      .join('\n');

    return [
      `Namaste ${acc.name},`,
      `Gentle payment reminder from *DEWASI MART (Jojawar)*:`,
      ``,
      unpaidLines,
      ``,
      `*Total Balance Due: ${formatINR(acc.totalDue)}*`,
      ``,
      `Pay via UPI (8875616577@okbizaxis) or Cash. For help call +91 ${STORE_CONTACT_PLACEHOLDERS.phone}. Thank you!`,
    ].join('\n');
  };

  const sendWhatsAppReminderText = (acc) => {
    const cleanPhone = String(acc.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('This customer does not have a valid 10-digit WhatsApp number.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = buildReminderMessage(acc);
    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const sendWhatsAppReminderWithPdf = async (acc) => {
    const cleanPhone = String(acc.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('This customer does not have a valid 10-digit WhatsApp number.');
      return;
    }
    const unpaidBills = acc.bills.filter((b) => b.billDue > 0);
    if (unpaidBills.length === 1) {
      await shareBillPdf(unpaidBills[0], showToast);
      return;
    }
    await shareLedgerPdf(acc, buildReminderMessage(acc), showToast);
  };

  const handleCopyBillImage = async (acc) => {
    const unpaidBills = acc.bills.filter((b) => b.billDue > 0);
    const targetBill = unpaidBills[unpaidBills.length - 1] || acc.bills[acc.bills.length - 1];
    if (!targetBill) return;
    await copyBillImageAndOpenWhatsApp(targetBill, showToast);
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
            placeholder="Search debtor by name, phone, or village..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'due' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('due')}
          >
            Unpaid Debtors Only
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('all')}
          >
            All Parties ({customerAccounts.length})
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
          <span>Showing {visibleAccounts.length} party ledger(s)</span>
          <span>
            Total Market Debtors (Receivables):{' '}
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
                      Billed: {formatINR(acc.totalBilled)} | Paid: {formatINR(acc.totalPaid)}
                      {acc.totalReturned > 0 ? ` | Returns: ${formatINR(acc.totalReturned)}` : ''}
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
                          >
                            QR
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => sendWhatsAppReminderWithPdf(acc)}
                          title="Shares Bill/Ledger PDF on mobile or downloads PDF + opens WhatsApp on PC"
                        >
                          Remind + PDF
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyBillImage(acc)}
                          title="Copies Bill + UPI QR image — press Ctrl+V in WhatsApp!"
                        >
                          Copy Bill Img
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => sendWhatsAppReminderText(acc)}
                        >
                          Text
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        downloadLedgerPdf(acc);
                        showToast('Party Ledger PDF downloaded!');
                      }}
                    >
                      Ledger PDF
                    </button>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setExpandedKey(isOpen ? null : acc.key)}
                    >
                      {isOpen ? 'Hide Ledger ▲' : 'Party Ledger ▼'}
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
                    <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: '8px' }}>
                      Debtor Statement / Ledger (Debit &amp; Credit History)
                    </strong>
                    <div className="table-wrap" style={{ marginBottom: '14px' }}>
                      <table className="data-table" style={{ minWidth: '580px' }}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Ref No.</th>
                            <th>Particulars</th>
                            <th>Debit (Bill)</th>
                            <th>Credit (Paid/Ret)</th>
                            <th>Running Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {acc.ledgerEntries.map((row, idx) => (
                            <tr key={`${row.ref}-${idx}`}>
                              <td>{new Date(row.date).toLocaleDateString('en-IN')}</td>
                              <td>
                                <strong>{row.ref}</strong>
                              </td>
                              <td>{row.particulars}</td>
                              <td style={{ color: row.debit > 0 ? 'var(--text)' : 'var(--text-light)' }}>
                                {row.debit > 0 ? formatINR(row.debit) : '-'}
                              </td>
                              <td style={{ color: row.credit > 0 ? 'var(--green-dark)' : 'var(--text-light)', fontWeight: row.credit > 0 ? 700 : 400 }}>
                                {row.credit > 0 ? formatINR(row.credit) : '-'}
                              </td>
                              <td>
                                <span className={`status-pill ${row.runningBalance > 0 ? 'status-out' : 'status-ok'}`}>
                                  {formatINR(row.runningBalance)} {row.runningBalance > 0 ? 'Dr' : ''}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '6px' }}>
                      Quick Open Bills
                    </strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {acc.bills.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenBill(b.id)}
                        >
                          {b.id} ({formatINR(b.billTotal)}{b.billDue > 0 ? ` • Due ${formatINR(b.billDue)}` : ' • Paid'})
                        </button>
                      ))}
                    </div>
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
            style={{ width: '100%', maxWidth: '480px', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.15rem' }}>Receive Udhaar Payment (Cash + UPI)</h3>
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
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-field">
                  <label>Cash Received (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder="Type Cash ₹"
                    value={payCash}
                    onChange={(e) => setPayCash(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-field">
                  <label>UPI / Bank Received (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder="Type UPI ₹"
                    value={payUpi}
                    onChange={(e) => setPayUpi(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                <span>
                  Total Entering: <strong style={{ color: 'var(--green-dark)' }}>{formatINR(totalEntering)}</strong>
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', padding: '2px 6px' }}
                    onClick={() => {
                      setPayCash(String(payModalCustomer.totalDue));
                      setPayUpi('');
                    }}
                  >
                    Fill All Cash
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', padding: '2px 6px' }}
                    onClick={() => {
                      setPayCash('');
                      setPayUpi(String(payModalCustomer.totalDue));
                    }}
                  >
                    Fill All UPI
                  </button>
                </div>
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
                <label>Note (optional)</label>
                <input
                  className="input-control"
                  placeholder="e.g., Half cash + half GPay"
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
