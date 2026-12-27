import React, { useEffect, useMemo, useState } from 'react';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR } from '../context/StoreContext';
import {
  copyBillImageAndOpenWhatsApp,
  downloadBillPdf,
  numberToIndianWords,
  shareBillPdf,
} from '../services/billPdf';
import {
  generateQrDataUrl,
  getOrderQrDetails,
  STORE_UPI_ID,
} from '../services/upiQr';
import { CloseIcon } from './Icons';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isBankMode(str = '') {
  const s = String(str).toLowerCase();
  return s.includes('upi') || s.includes('bank') || s.includes('gpay') || s.includes('phonepe');
}

export default function BillModal({ order, onClose, onSaveUpdates, showToast }) {
  const historySum = useMemo(
    () => (order.paymentHistory || []).reduce((s, p) => s + (Number(p.amount) || 0), 0),
    [order.paymentHistory]
  );

  const initialUpfront = useMemo(() => {
    if (order.cashPaid !== undefined || order.upiPaid !== undefined) {
      return {
        pending: order.paidAmount === null || order.paidAmount === undefined || order.paidAmount === '',
        cash: Number(order.cashPaid || 0),
        upi: Number(order.upiPaid || 0),
      };
    }
    if (order.paidAmount === null || order.paidAmount === undefined || order.paidAmount === '') {
      return { pending: true, cash: 0, upi: 0 };
    }
    const upfront = Math.max(0, Number(order.paidAmount) - historySum);
    return isBankMode(order.paymentMethod)
      ? { pending: false, cash: 0, upi: upfront }
      : { pending: false, cash: upfront, upi: 0 };
  }, [order, historySum]);

  const [discount, setDiscount] = useState(String(order.discount ?? 0));
  const [deliveryFee, setDeliveryFee] = useState(String(order.deliveryFee ?? 0));
  const [cashPaid, setCashPaid] = useState(String(initialUpfront.cash));
  const [upiPaid, setUpiPaid] = useState(String(initialUpfront.upi));
  const [isPaymentPending, setIsPaymentPending] = useState(initialUpfront.pending);
  const [notes, setNotes] = useState(order.notes || '');
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copyingImg, setCopyingImg] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const liveOrder = useMemo(() => {
    const subtotal = Number(order.subtotal) || 0;
    const discountNum = Math.max(0, Number(discount) || 0);
    const deliveryNum = Math.max(0, Number(deliveryFee) || 0);
    const total = Math.max(1, Math.round(subtotal - discountNum + deliveryNum));

    const cashNum = Math.max(0, Number(cashPaid) || 0);
    const upiNum = Math.max(0, Number(upiPaid) || 0);
    const totalPaid = isPaymentPending ? null : cashNum + upiNum + historySum;

    let derivedMethod = 'Payment Pending';
    if (!isPaymentPending) {
      if (cashNum > 0 && upiNum > 0) derivedMethod = 'Cash + UPI';
      else if (upiNum > 0) derivedMethod = 'UPI / PhonePe / GPay';
      else if (cashNum > 0 || historySum > 0) derivedMethod = 'Cash';
      else derivedMethod = 'Udhaar / Credit';
    }

    return {
      ...order,
      subtotal,
      discount: discountNum,
      deliveryFee: deliveryNum,
      total,
      cashPaid: isPaymentPending ? 0 : cashNum,
      upiPaid: isPaymentPending ? 0 : upiNum,
      paidAmount: totalPaid,
      paymentMethod: derivedMethod,
      notes: notes.trim(),
    };
  }, [order, discount, deliveryFee, cashPaid, upiPaid, isPaymentPending, historySum, notes]);

  const returnCredit = Number(liveOrder.returnCreditApplied) || 0;
  const rawDue =
    liveOrder.paidAmount !== null
      ? Math.max(0, liveOrder.total - liveOrder.paidAmount - returnCredit)
      : liveOrder.total;
  const balanceDue = rawDue < 0.5 ? 0 : Math.round(rawDue);

  const qrDetails = useMemo(
    () =>
      getOrderQrDetails({
        ...liveOrder,
        paidAmount:
          liveOrder.paidAmount !== null ? liveOrder.paidAmount + returnCredit : null,
      }),
    [liveOrder, returnCredit]
  );

  useEffect(() => {
    let active = true;
    generateQrDataUrl(qrDetails.upiUrl, 160)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('Bill QR error:', err));
    return () => {
      active = false;
    };
  }, [qrDetails.upiUrl]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveUpdates(order.id, {
        discount: liveOrder.discount,
        deliveryFee: liveOrder.deliveryFee,
        total: liveOrder.total,
        cashPaid: liveOrder.cashPaid,
        upiPaid: liveOrder.upiPaid,
        paidAmount: liveOrder.paidAmount,
        paymentMethod: liveOrder.paymentMethod,
        notes: liveOrder.notes,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleMarkRemainingPaid = async (mode) => {
    const curCash = isPaymentPending ? 0 : Math.max(0, Number(cashPaid) || 0);
    const curUpi = isPaymentPending ? 0 : Math.max(0, Number(upiPaid) || 0);
    const rem = Math.max(0, liveOrder.total - returnCredit - historySum - curCash - curUpi);

    const nextCash = mode === 'cash' ? Math.round((curCash + rem) * 100) / 100 : curCash;
    const nextUpi = mode === 'upi' ? Math.round((curUpi + rem) * 100) / 100 : curUpi;

    setIsPaymentPending(false);
    setCashPaid(String(nextCash));
    setUpiPaid(String(nextUpi));

    const nextMethod =
      nextCash > 0 && nextUpi > 0
        ? 'Cash + UPI'
        : nextUpi > 0
        ? 'UPI / PhonePe / GPay'
        : 'Cash';

    setSaving(true);
    try {
      await onSaveUpdates(order.id, {
        discount: liveOrder.discount,
        deliveryFee: liveOrder.deliveryFee,
        total: liveOrder.total,
        cashPaid: nextCash,
        upiPaid: nextUpi,
        paidAmount: nextCash + nextUpi + historySum,
        paymentMethod: nextMethod,
        notes: notes.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSharePdf = async () => {
    setSharing(true);
    try {
      await shareBillPdf(liveOrder, showToast);
    } finally {
      setSharing(false);
    }
  };

  const handleCopyBillImg = async () => {
    setCopyingImg(true);
    try {
      await copyBillImageAndOpenWhatsApp(liveOrder, showToast);
    } catch (err) {
      console.error('Copy bill image error:', err);
      showToast('Could not copy bill image.');
    } finally {
      setCopyingImg(false);
    }
  };

  const handleSendWhatsAppText = () => {
    const cleanPhone = String(liveOrder.customer?.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('Enter a valid 10-digit customer phone on the bill first.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const itemLines = (liveOrder.items || [])
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.name}${i.unit ? ` (${i.unit})` : ''} x ${i.quantity} = ${formatINR(
            i.price * i.quantity
          )}`
      )
      .join('\n');

    const msg = [
      `*DEWASI MART - BILL RECEIPT*`,
      `Bill No: *${liveOrder.id}*`,
      `Date: ${new Date(liveOrder.createdAt).toLocaleDateString('en-IN')}`,
      `Customer: ${liveOrder.customer?.name || 'Customer'}`,
      ``,
      itemLines,
      ``,
      liveOrder.discount > 0 ? `Discount: - ${formatINR(liveOrder.discount)}` : null,
      liveOrder.deliveryFee > 0 ? `Delivery: ${formatINR(liveOrder.deliveryFee)}` : null,
      `*Total: ${formatINR(liveOrder.total)}*`,
      liveOrder.paidAmount !== null
        ? `Paid: ${formatINR(liveOrder.paidAmount)} | Balance Due: *${formatINR(balanceDue)}*`
        : `Payment: Awaiting Payment`,
      balanceDue > 0 ? `Pay via UPI: ${STORE_UPI_ID}` : null,
      ``,
      `Thank you! - DEWASI MART, Jojawar (+91 ${STORE_CONTACT_PLACEHOLDERS.phone})`,
    ]
      .filter(Boolean)
      .join('\n');

    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handlePrintThermal = () => {
    const win = window.open('', '_blank', 'width=360,height=680');
    if (!win) {
      showToast('Please allow popups to print thermal receipt.');
      return;
    }

    const rowsHtml = (liveOrder.items || [])
      .map(
        (item) => `
          <tr>
            <td style="padding:3px 0;">
              <strong>${escapeHtml(item.name)}</strong>
              ${item.unit ? `<br/><span style="font-size:10px;color:#444;">${escapeHtml(item.unit)}</span>` : ''}
            </td>
            <td style="text-align:center;padding:3px 2px;">${Number(item.quantity)}</td>
            <td style="text-align:right;padding:3px 0;">${escapeHtml(formatINR(item.price * item.quantity))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt ${escapeHtml(liveOrder.id)}</title>
        <style>
          @page { size: 80mm auto; margin: 4mm; }
          body { font-family: monospace, Arial, sans-serif; width: 72mm; margin: 0 auto; padding: 6px; color: #000; font-size: 12px; }
          .center { text-align: center; }
          .dash { border-top: 1px dashed #000; margin: 6px 0; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th { border-bottom: 1px dashed #000; text-align: left; padding-bottom: 3px; }
          .row { display: flex; justify-content: space-between; font-size: 12px; margin: 2px 0; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="center">
          <strong style="font-size:16px;">DEWASI MART</strong><br/>
          <span style="font-size:10px;">Near Post Office, Jojawar (306022)</span><br/>
          <span style="font-size:10px;">Ph: +91 ${escapeHtml(STORE_CONTACT_PLACEHOLDERS.phone)}</span>
        </div>
        <div class="dash"></div>
        <div style="font-size:11px;">
          <div><strong>Bill:</strong> ${escapeHtml(liveOrder.id)}</div>
          <div><strong>Date:</strong> ${escapeHtml(new Date(liveOrder.createdAt).toLocaleString('en-IN'))}</div>
          <div><strong>Cust:</strong> ${escapeHtml(liveOrder.customer?.name || 'Walk-in')} (${escapeHtml(liveOrder.customer?.phone || '-')})</div>
        </div>
        <div class="dash"></div>
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th style="text-align:center;">Qty</th>
              <th style="text-align:right;">Amt</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="dash"></div>
        <div class="row"><span>Subtotal:</span><span>${escapeHtml(formatINR(liveOrder.subtotal))}</span></div>
        ${liveOrder.discount > 0 ? `<div class="row"><span>Discount:</span><span>-${escapeHtml(formatINR(liveOrder.discount))}</span></div>` : ''}
        ${liveOrder.deliveryFee > 0 ? `<div class="row"><span>Delivery:</span><span>${escapeHtml(formatINR(liveOrder.deliveryFee))}</span></div>` : ''}
        <div class="row" style="font-size:15px;font-weight:bold;margin-top:4px;">
          <span>TOTAL:</span><span>${escapeHtml(formatINR(liveOrder.total))}</span>
        </div>
        ${
          liveOrder.paidAmount !== null
            ? `<div class="row"><span>Paid (${escapeHtml(liveOrder.paymentMethod)}):</span><span>${escapeHtml(formatINR(liveOrder.paidAmount))}</span></div>
               <div class="row" style="font-weight:bold;"><span>Balance Due:</span><span>${escapeHtml(formatINR(balanceDue))}</span></div>`
            : `<div class="row" style="font-weight:bold;"><span>Payment:</span><span>Awaiting</span></div>`
        }
        ${
          qrDataUrl
            ? `<div class="center" style="margin-top:8px;">
                 <img src="${qrDataUrl}" style="width:96px;height:96px;" /><br/>
                 <span style="font-size:10px;">UPI: ${escapeHtml(qrDetails.upiId)}</span>
               </div>`
            : ''
        }
        <div class="dash"></div>
        <div class="center" style="font-size:10px;">Thank you! Visit DEWASI MART again!</div>
        <div class="no-print center" style="margin-top:12px;">
          <button onclick="window.print()" style="background:#15803d;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:bold;cursor:pointer;">Print 80mm Receipt</button>
        </div>
      </body>
      </html>
    `);
    win.document.close();
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=780,height=860');
    if (!win) {
      showToast('Please allow popups to print the bill.');
      return;
    }

    const rowsHtml = (liveOrder.items || [])
      .map(
        (item, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(item.name)}<br/><small>${escapeHtml(item.unit)}</small></td>
            <td>${Number(item.quantity)}</td>
            <td>${escapeHtml(formatINR(item.price))}</td>
            <td>${escapeHtml(formatINR(item.price * item.quantity))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Bill ${escapeHtml(liveOrder.id)} - DEWASI MART</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #1b201d; max-width: 740px; margin: auto; }
          .head { border-bottom: 2px solid #15803d; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; gap: 12px; }
          .head h1 { margin: 0; font-size: 22px; color: #15803d; }
          .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 18px; font-size: 13px; background: #f8faf9; padding: 12px; border: 1px solid #e2e8e4; border-radius: 6px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
          th, td { border: 1px solid #d1d9d4; padding: 8px 10px; text-align: left; }
          th { background: #f1f5f2; }
          .bottom { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; }
          .qrbox { display: flex; gap: 10px; align-items: center; margin-top: 12px; padding: 8px; border: 1px solid #15803d; border-radius: 6px; background: #f8faf9; }
          .totals { text-align: right; font-size: 13px; min-width: 230px; }
          .totals strong { font-size: 17px; color: #15803d; }
          .sig { margin-top: 34px; display: flex; justify-content: space-between; font-size: 12px; border-top: 1px solid #e2e8e4; padding-top: 12px; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>DEWASI MART</h1>
            <div style="font-size:12px;color:#5a655f;">${escapeHtml(STORE_CONTACT_PLACEHOLDERS.address)}</div>
            <div style="font-size:12px;color:#5a655f;">Phone / WhatsApp: +91 ${escapeHtml(STORE_CONTACT_PLACEHOLDERS.phone)} | ${escapeHtml(STORE_CONTACT_PLACEHOLDERS.email)}</div>
          </div>
          <div style="text-align:right;font-size:13px;">
            <strong>${isPaymentPending ? 'ESTIMATE / BILL' : 'RETAIL BILL'}</strong><br/>
            Bill No: ${escapeHtml(liveOrder.id)}<br/>
            Date: ${escapeHtml(new Date(liveOrder.createdAt).toLocaleString('en-IN'))}
          </div>
        </div>

        <div class="meta">
          <div>
            <strong>Customer:</strong> ${escapeHtml(liveOrder.customer?.name)}<br/>
            <strong>Phone:</strong> ${escapeHtml(liveOrder.customer?.phone || '-')}<br/>
            <strong>Address:</strong> ${escapeHtml(liveOrder.customer?.address || '')}, ${escapeHtml(liveOrder.customer?.village || '')} ${liveOrder.customer?.pincode ? '- ' + escapeHtml(liveOrder.customer.pincode) : ''}
          </div>
          <div style="text-align:right;">
            <strong>Payment:</strong> ${escapeHtml(liveOrder.paymentMethod)}<br/>
            <strong>Status:</strong> ${escapeHtml(liveOrder.status)}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item Description</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="bottom">
          <div style="font-size:12px;max-width:360px;">
            <strong>Amount in Words:</strong><br/>
            ${escapeHtml(numberToIndianWords(liveOrder.total))}
            ${liveOrder.notes ? `<div style="margin-top:6px;"><strong>Notes:</strong> ${escapeHtml(liveOrder.notes)}</div>` : ''}
            ${
              qrDataUrl
                ? `<div class="qrbox">
                    <img src="${qrDataUrl}" style="width:76px;height:76px;" />
                    <div style="font-size:11px;">
                      <strong style="color:#15803d;">SCAN &amp; PAY VIA UPI</strong><br/>
                      <strong>${escapeHtml(qrDetails.label)}</strong><br/>
                      UPI ID: ${escapeHtml(qrDetails.upiId)}
                    </div>
                  </div>`
                : ''
            }
          </div>
          <div class="totals">
            <div>Subtotal: ${escapeHtml(formatINR(liveOrder.subtotal))}</div>
            ${liveOrder.discount > 0 ? `<div style="color:#15803d;">Discount: - ${escapeHtml(formatINR(liveOrder.discount))}</div>` : ''}
            <div>Delivery: ${liveOrder.deliveryFee === 0 ? 'FREE' : escapeHtml(formatINR(liveOrder.deliveryFee))}</div>
            <div style="margin-top:6px;"><strong>Total: ${escapeHtml(formatINR(liveOrder.total))}</strong></div>
            ${
              liveOrder.paidAmount !== null
                ? `<div>Paid: ${escapeHtml(formatINR(liveOrder.paidAmount))}</div>
                   <div style="font-weight:bold;color:${balanceDue > 0 ? '#b91c1c' : '#15803d'};">Balance Due: ${escapeHtml(formatINR(balanceDue))}</div>`
                : `<div style="font-weight:bold;color:#b45309;">Payment: Awaiting Payment</div>`
            }
          </div>
        </div>

        <div class="sig">
          <span>Thank you for shopping at DEWASI MART, Jojawar!</span>
          <strong>For DEWASI MART (Authorised Signatory)</strong>
        </div>

        <div class="no-print" style="margin-top:22px;text-align:center;">
          <button onclick="window.print()" style="background:#15803d;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:bold;cursor:pointer;">Print Bill</button>
        </div>
      </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.55)',
        zIndex: 70,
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
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Bill &amp; PDF &mdash; {liveOrder.id}</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {new Date(liveOrder.createdAt).toLocaleString('en-IN')}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleCopyBillImg}
              disabled={copyingImg}
              title="Copies Bill + UPI QR as an image and opens WhatsApp — press Ctrl+V to send!"
            >
              {copyingImg ? 'Copying...' : 'Copy Bill Img'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSendWhatsAppText}
            >
              WhatsApp Text
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSharePdf}
              disabled={sharing}
            >
              {sharing ? 'Preparing...' : 'Share PDF'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                downloadBillPdf(liveOrder);
                showToast('PDF Bill downloaded!');
              }}
            >
              PDF
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handlePrintThermal}>
              Print 80mm
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handlePrint}>
              Print A4
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Close bill"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            marginBottom: '16px',
            fontSize: '0.88rem',
          }}
        >
          <div>
            <strong>Customer:</strong> {liveOrder.customer?.name || 'Walk-in Customer'}
            <br />
            <strong>Phone:</strong> {liveOrder.customer?.phone || '-'}
            <br />
            <strong>Address:</strong> {liveOrder.customer?.address || '-'}{' '}
            {liveOrder.customer?.village ? `, ${liveOrder.customer.village}` : ''}{' '}
            {liveOrder.customer?.pincode ? `- ${liveOrder.customer.pincode}` : ''}
          </div>
          <div style={{ textAlign: 'right' }}>
            <strong>Mode:</strong> {liveOrder.paymentMethod}
            <br />
            <strong>Status:</strong> {liveOrder.status}
          </div>
        </div>

        <div className="table-wrap" style={{ marginBottom: '16px' }}>
          <table className="data-table" style={{ minWidth: '500px' }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {(liveOrder.items || []).map((item, idx) => (
                <tr key={`${item.productId}-${idx}`}>
                  <td>{idx + 1}</td>
                  <td>
                    <strong>{item.name}</strong>
                    {item.unit && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {item.unit}
                      </div>
                    )}
                  </td>
                  <td>{item.quantity}</td>
                  <td>{formatINR(item.price)}</td>
                  <td>
                    <strong>{formatINR(item.price * item.quantity)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '14px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <strong style={{ fontSize: '0.9rem' }}>
              Payment &amp; Billing Adjustments (Split Cash + UPI)
            </strong>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {balanceDue > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving}
                    onClick={() => handleMarkRemainingPaid('cash')}
                  >
                    Mark Paid (Cash)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={saving}
                    onClick={() => handleMarkRemainingPaid('upi')}
                  >
                    Mark Paid (UPI)
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setIsPaymentPending(true);
                  setCashPaid('0');
                  setUpiPaid('0');
                }}
              >
                Mark Unpaid / Pending
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label>Discount (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Delivery / Transport (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>At-Bill Cash Paid (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={isPaymentPending ? '0' : cashPaid}
                onChange={(e) => {
                  setIsPaymentPending(false);
                  setCashPaid(e.target.value);
                }}
              />
            </div>
            <div className="form-field">
              <label>At-Bill UPI / Bank Paid (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={isPaymentPending ? '0' : upiPaid}
                onChange={(e) => {
                  setIsPaymentPending(false);
                  setUpiPaid(e.target.value);
                }}
              />
            </div>
            <div className="form-field full">
              <label>Bill Remarks / Notes (optional)</label>
              <input
                className="input-control"
                placeholder="e.g., Half cash + half UPI, Balance due next week"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {historySum > 0 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--green-dark)', marginTop: '8px', fontWeight: 600 }}>
              + Later Khata Payments Recorded: {formatINR(historySum)}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '14px',
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                background: '#ffffff',
                border: '1px solid var(--green-border)',
                borderRadius: '8px',
                padding: '8px 12px',
              }}
            >
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="UPI QR"
                  style={{ width: '74px', height: '74px', display: 'block' }}
                />
              )}
              <div style={{ fontSize: '0.8rem' }}>
                <strong style={{ color: 'var(--green-dark)' }}>Scan &amp; Pay (UPI)</strong>
                <div style={{ fontWeight: 700 }}>{qrDetails.label}</div>
                <div style={{ color: 'var(--text-muted)' }}>{qrDetails.upiId}</div>
              </div>
            </div>

            <div style={{ textAlign: 'right', fontSize: '0.92rem' }}>
              <div>
                Total Payable:{' '}
                <strong style={{ fontSize: '1.15rem', color: 'var(--green-dark)' }}>
                  {formatINR(liveOrder.total)}
                </strong>
              </div>
              {liveOrder.paidAmount !== null ? (
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: balanceDue > 0 ? 'var(--danger)' : 'var(--green-dark)',
                  }}
                >
                  Paid: {formatINR(liveOrder.paidAmount)} | Balance Due: {formatINR(balanceDue)}
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--amber)' }}>
                  Payment Status: Awaiting Customer Payment
                </div>
              )}
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {numberToIndianWords(liveOrder.total)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving Bill...' : 'Save Bill Adjustments to Cloud'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}