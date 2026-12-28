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

function compressAttachmentImage(file, maxSize = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 480000) {
          reject(new Error('Photo is still too large. Please pick a smaller image.'));
          return;
        }
        resolve({ name: file.name || 'photo.jpg', type: 'image/jpeg', dataUrl });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function readAttachmentFile(file) {
  if (file.type.startsWith('image/')) {
    return compressAttachmentImage(file);
  }
  if (file.size > 420 * 1024) {
    return Promise.reject(
      new Error('File is larger than 420 KB. Upload a photo/screenshot or smaller PDF.')
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      resolve({
        name: file.name || 'attachment',
        type: file.type || 'application/octet-stream',
        dataUrl: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  });
}

export default function KhataTab({
  orders,
  purchases = [],
  returns = [],
  onRecordPayments,
  onRecordSupplierPayments,
  onCreatePurchase,
  onDeletePurchase,
  onOpenBill,
  onOpenQr,
  showToast,
}) {
  const [khataMode, setKhataMode] = useState('debtors'); // 'debtors' | 'creditors'
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('due');
  const [expandedKey, setExpandedKey] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);

  // Customer (Debtor) payment modal
  const [payModalCustomer, setPayModalCustomer] = useState(null);
  const [payCash, setPayCash] = useState('');
  const [payUpi, setPayUpi] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payAttachment, setPayAttachment] = useState(null);
  const [targetBillId, setTargetBillId] = useState('AUTO');
  const [savingPay, setSavingPay] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);

  // Supplier (Creditor) payment modal
  const [payModalSupplier, setPayModalSupplier] = useState(null);
  const [supPayCash, setSupPayCash] = useState('');
  const [supPayUpi, setSupPayUpi] = useState('');
  const [supPayNote, setSupPayNote] = useState('');
  const [supPayAttachment, setSupPayAttachment] = useState(null);
  const [supTargetPurId, setSupTargetPurId] = useState('AUTO');
  const [savingSupPay, setSavingSupPay] = useState(false);

  // Add Supplier Credit / Bill modal or form
  const [showAddCreditor, setShowAddCreditor] = useState(false);
  const [credName, setCredName] = useState('');
  const [credPhone, setCredPhone] = useState('');
  const [credInv, setCredInv] = useState('');
  const [credTotal, setCredTotal] = useState('');
  const [credPaid, setCredPaid] = useState('0');
  const [credNote, setCredNote] = useState('');
  const [credAttachment, setCredAttachment] = useState(null);
  const [savingCred, setSavingCred] = useState(false);

  const handleAttachFile = async (e, setter) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await readAttachmentFile(file);
      setter(att);
    } catch (err) {
      showToast(err.message || 'Could not attach file.');
    }
  };

  const openOrDownloadAttachment = (att) => {
    if (!att?.dataUrl) return;
    if (att.type?.startsWith('image/') || att.dataUrl.startsWith('data:image/')) {
      setPreviewAttachment(att);
    } else {
      const a = document.createElement('a');
      a.href = att.dataUrl;
      a.download = att.name || 'attachment';
      a.click();
    }
  };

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
        particulars: `${o.source === 'Shop Counter' ? 'Counter Bill' : 'Order'} (${(o.items || []).length} items)${o.notes ? ' — ' + o.notes : ''}`,
        debit: billTotal,
        credit: 0,
        attachment: null,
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
          attachment: null,
        });
      }

      (o.paymentHistory || []).forEach((p) => {
        acc.rawEvents.push({
          date: p.date,
          ref: o.id,
          particulars: `Payment Received (${p.method})${p.note ? ' — ' + p.note : ''}`,
          debit: 0,
          credit: Number(p.amount) || 0,
          attachment: p.attachment || null,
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
        particulars: `Sales Return Credit (${ret.orderId || ''})${ret.reason ? ' — ' + ret.reason : ''}`,
        debit: 0,
        credit: Number(ret.total) || 0,
        attachment: null,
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

  const supplierAccounts = useMemo(() => {
    const map = {};

    purchases.forEach((pur) => {
      const name = (pur.supplierName || 'Supplier').trim();
      const key = `sup-${name.toLowerCase()}`;
      if (!map[key]) {
        map[key] = {
          key,
          name,
          phone: pur.supplierPhone || '-',
          village: 'Supplier',
          totalBilled: 0,
          totalPaid: 0,
          totalReturned: 0,
          totalDue: 0,
          bills: [],
          rawEvents: [],
        };
      }
      const acc = map[key];
      if (acc.phone === '-' && pur.supplierPhone) {
        acc.phone = pur.supplierPhone;
      }

      const purTotal = Math.max(0, Number(pur.total) || 0);
      const purPaid = Math.max(0, Number(pur.paidAmount) || 0);
      const rawDue = Math.max(0, purTotal - purPaid);
      const purDue = rawDue < 0.5 ? 0 : Math.round(rawDue);

      acc.totalBilled += purTotal;
      acc.totalPaid += Math.min(purTotal, purPaid);
      acc.totalDue += purDue;
      acc.bills.push({
        ...pur,
        purTotal,
        purPaid,
        purDue,
      });

      const itemsDesc =
        (pur.items || []).length > 0
          ? `Purchase (${pur.items.length} items)`
          : 'Credit / Opening Balance';
      acc.rawEvents.push({
        date: pur.createdAt,
        ref: pur.invoiceNo ? `${pur.id} (${pur.invoiceNo})` : pur.id,
        rawPurchaseId: (pur.items || []).length === 0 ? pur.id : null,
        particulars: `${itemsDesc}${pur.note ? ' — ' + pur.note : ''}`,
        debit: purTotal,
        credit: 0,
        attachment: pur.attachment || null,
      });

      const historySum = (pur.paymentHistory || []).reduce(
        (s, p) => s + (Number(p.amount) || 0),
        0
      );
      const initialPaid = Math.max(0, purPaid - historySum);
      if (initialPaid > 0) {
        acc.rawEvents.push({
          date: pur.createdAt,
          ref: pur.id,
          particulars: `Paid on Purchase (${pur.paymentMethod || 'Cash'})`,
          debit: 0,
          credit: initialPaid,
          attachment: null,
        });
      }

      (pur.paymentHistory || []).forEach((p) => {
        acc.rawEvents.push({
          date: p.date,
          ref: pur.id,
          particulars: `Paid to Supplier (${p.method})${p.note ? ' — ' + p.note : ''}`,
          debit: 0,
          credit: Number(p.amount) || 0,
          attachment: p.attachment || null,
        });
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
  }, [purchases]);

  const totalMarketUdhaar = useMemo(
    () => customerAccounts.reduce((s, c) => s + c.totalDue, 0),
    [customerAccounts]
  );

  const totalSupplierPayable = useMemo(
    () => supplierAccounts.reduce((s, c) => s + c.totalDue, 0),
    [supplierAccounts]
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

  const visibleSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return supplierAccounts.filter((s) => {
      const modeOk = filterMode === 'all' || s.totalDue > 0;
      const qOk =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.bills.some((b) => (b.invoiceNo || '').toLowerCase().includes(q));
      return modeOk && qOk;
    });
  }, [supplierAccounts, search, filterMode]);

  const openReceivePayment = (acc) => {
    setPayModalCustomer(acc);
    setPayCash('');
    setPayUpi('');
    setPayNote('');
    setPayAttachment(null);
    setTargetBillId('AUTO');
  };

  const openPaySupplier = (sup) => {
    setPayModalSupplier(sup);
    setSupPayCash('');
    setSupPayUpi('');
    setSupPayNote('');
    setSupPayAttachment(null);
    setSupTargetPurId('AUTO');
  };

  const openAddCreditForSupplier = (sup = null) => {
    setCredName(sup?.name || '');
    setCredPhone(sup?.phone && sup.phone !== '-' ? sup.phone : '');
    setCredInv('');
    setCredTotal('');
    setCredPaid('0');
    setCredNote('');
    setCredAttachment(null);
    setShowAddCreditor(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalEntering = Math.round((Number(payCash) || 0) + (Number(payUpi) || 0));
  const supTotalEntering = Math.round((Number(supPayCash) || 0) + (Number(supPayUpi) || 0));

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
        ...(idx === 0 && payAttachment ? { attachment: payAttachment } : {}),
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

  const handleSaveSupplierPayment = async (e) => {
    e.preventDefault();
    if (!payModalSupplier || !onRecordSupplierPayments) return;

    const cashAmt = Math.max(0, Math.round(Number(supPayCash) || 0));
    const upiAmt = Math.max(0, Math.round(Number(supPayUpi) || 0));
    const totalAmt = cashAmt + upiAmt;
    const dueRounded = Math.round(payModalSupplier.totalDue);

    if (totalAmt <= 0) {
      showToast('Enter Cash or UPI/Bank amount greater than ₹0.');
      return;
    }
    if (totalAmt > dueRounded) {
      showToast(
        `Total (${formatINR(totalAmt)}) cannot exceed supplier payable (${formatINR(dueRounded)}).`
      );
      return;
    }

    const unpaidBills = payModalSupplier.bills.filter((b) => b.purDue > 0);
    let billsToPay = unpaidBills;
    if (supTargetPurId !== 'AUTO') {
      const specific = unpaidBills.find((b) => b.id === supTargetPurId);
      if (!specific) {
        showToast('Selected purchase invoice has no pending due.');
        return;
      }
      if (totalAmt > specific.purDue) {
        showToast(
          `Invoice ${specific.id} only has ${formatINR(specific.purDue)} due. Choose "Auto" to spread across invoices.`
        );
        return;
      }
      billsToPay = [specific];
    }

    let remCash = cashAmt;
    let remUpi = upiAmt;
    const nowIso = new Date().toISOString();
    const updates = [];

    billsToPay.forEach((pur, idx) => {
      const totalRem = remCash + remUpi;
      if (totalRem <= 0) return;

      const appliedTotal = Math.min(totalRem, pur.purDue);
      if (appliedTotal <= 0) return;

      const appliedCash = Math.min(remCash, appliedTotal);
      const appliedUpi = Math.min(remUpi, appliedTotal - appliedCash);
      remCash -= appliedCash;
      remUpi -= appliedUpi;

      const methodStr =
        appliedCash > 0 && appliedUpi > 0
          ? 'Cash + UPI'
          : appliedUpi > 0
          ? 'UPI / Bank'
          : 'Cash';

      const newPaid =
        appliedTotal >= pur.purDue ? pur.purTotal : pur.purPaid + appliedTotal;

      const entry = {
        id: `SPAY-${Date.now()}-${idx}`,
        amount: appliedTotal,
        cashAmount: appliedCash,
        upiAmount: appliedUpi,
        method: methodStr,
        date: nowIso,
        note: supPayNote.trim(),
        ...(idx === 0 && supPayAttachment ? { attachment: supPayAttachment } : {}),
      };

      updates.push({
        purchaseId: pur.id,
        paidAmount: newPaid,
        paymentHistory: [...(pur.paymentHistory || []), entry],
      });
    });

    setSavingSupPay(true);
    try {
      await onRecordSupplierPayments(updates);
      setPayModalSupplier(null);
    } catch (err) {
      showToast(err.message || 'Could not record supplier payment.');
    } finally {
      setSavingSupPay(false);
    }
  };

  const handleSaveDirectCreditor = async (e) => {
    e.preventDefault();
    if (!onCreatePurchase) return;
    if (!credName.trim()) {
      showToast('Enter supplier / creditor name.');
      return;
    }
    const totNum = Math.round(Number(credTotal) || 0);
    const paidNum = Math.max(0, Math.round(Number(credPaid) || 0));
    if (totNum <= 0) {
      showToast('Enter a valid total amount > ₹0.');
      return;
    }

    setSavingCred(true);
    try {
      await onCreatePurchase(
        {
          supplierName: credName.trim(),
          supplierPhone: credPhone.trim(),
          invoiceNo: credInv.trim(),
          items: [],
          total: totNum,
          paidAmount: Math.min(totNum, paidNum),
          paymentMethod: paidNum > 0 ? 'Cash' : 'Credit',
          note: credNote.trim() || 'Creditor Khata Entry',
          ...(credAttachment ? { attachment: credAttachment } : {}),
        },
        false
      );
      setExpandedKey(`sup-${credName.trim().toLowerCase()}`);
      setCredName('');
      setCredPhone('');
      setCredInv('');
      setCredTotal('');
      setCredPaid('0');
      setCredNote('');
      setCredAttachment(null);
      setShowAddCreditor(false);
    } finally {
      setSavingCred(false);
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
            className={`btn btn-sm ${khataMode === 'debtors' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setKhataMode('debtors');
              setExpandedKey(null);
            }}
          >
            Debtors Khata (Customers: {formatINR(totalMarketUdhaar)})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${khataMode === 'creditors' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setKhataMode('creditors');
              setExpandedKey(null);
            }}
          >
            Creditors Khata (Suppliers: {formatINR(totalSupplierPayable)})
          </button>
        </div>

        {khataMode === 'creditors' && onCreatePurchase && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              if (showAddCreditor) setShowAddCreditor(false);
              else openAddCreditForSupplier(null);
            }}
          >
            {showAddCreditor ? 'Close Form' : '+ Add New Supplier Credit'}
          </button>
        )}
      </div>

      {lastReceipt && khataMode === 'debtors' && (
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

      {showAddCreditor && khataMode === 'creditors' && (
        <form
          onSubmit={handleSaveDirectCreditor}
          className="card-box"
          style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
            Add Supplier Credit / Bill Entry (Does Not Change Stock)
          </h3>
          <div className="form-grid">
            <div className="form-field">
              <label>Supplier / Creditor Name *</label>
              <input
                className="input-control"
                placeholder="e.g., Tarpin Jodhpur"
                value={credName}
                onChange={(e) => setCredName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-field">
              <label>Supplier Phone (optional)</label>
              <input
                type="tel"
                maxLength={10}
                className="input-control"
                placeholder="10-digit mobile"
                value={credPhone}
                onChange={(e) => setCredPhone(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Bill / Invoice No. (optional)</label>
              <input
                className="input-control"
                placeholder="e.g., OP-BAL or INV-102"
                value={credInv}
                onChange={(e) => setCredInv(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Credit Amount (₹) *</label>
              <input
                type="number"
                min="1"
                className="input-control"
                placeholder="Amount ₹"
                value={credTotal}
                onChange={(e) => setCredTotal(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Already Paid Now (₹)</label>
              <input
                type="number"
                min="0"
                className="input-control"
                value={credPaid}
                onChange={(e) => setCredPaid(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Attach Bill Photo / PDF (optional)</label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => handleAttachFile(e, setCredAttachment)}
                style={{ fontSize: '0.8rem' }}
              />
              {credAttachment && (
                <div style={{ fontSize: '0.76rem', color: 'var(--green-dark)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span>Attached: {credAttachment.name}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '1px 6px', fontSize: '0.72rem' }}
                    onClick={() => setCredAttachment(null)}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
            <div className="form-field full">
              <label>Notes / Particulars</label>
              <textarea
                rows={2}
                className="input-control"
                placeholder="Write item details, tempo charge, or remarks..."
                value={credNote}
                onChange={(e) => setCredNote(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingCred}>
              {savingCred ? 'Saving...' : 'Save to Creditors Khata'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddCreditor(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card-box" style={{ padding: '14px 16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <input
            type="text"
            className="input-control"
            style={{ flex: '1 1 240px' }}
            placeholder={
              khataMode === 'debtors'
                ? 'Search debtor by name, phone, or village...'
                : 'Search supplier / creditor by name, phone, or invoice...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'due' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('due')}
          >
            {khataMode === 'debtors' ? 'Unpaid Debtors Only' : 'Unpaid Suppliers Only'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('all')}
          >
            All Parties ({khataMode === 'debtors' ? customerAccounts.length : supplierAccounts.length})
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
          <span>
            Showing{' '}
            {khataMode === 'debtors' ? visibleAccounts.length : visibleSuppliers.length} party
            ledger(s)
          </span>
          {khataMode === 'debtors' ? (
            <span>
              Total Market Debtors (Receivables):{' '}
              <strong style={{ color: 'var(--danger)' }}>{formatINR(totalMarketUdhaar)}</strong>
            </span>
          ) : (
            <span>
              Total Supplier Creditors (Payables):{' '}
              <strong style={{ color: 'var(--danger)' }}>{formatINR(totalSupplierPayable)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* DEBTORS (CUSTOMERS) LIST */}
      {khataMode === 'debtors' &&
        (visibleAccounts.length === 0 ? (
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
                        <table className="data-table" style={{ minWidth: '620px' }}>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Ref No.</th>
                              <th>Particulars &amp; Notes</th>
                              <th>File / Photo</th>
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
                                <td>
                                  {row.attachment ? (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                                      onClick={() => openOrDownloadAttachment(row.attachment)}
                                    >
                                      View File
                                    </button>
                                  ) : (
                                    '-'
                                  )}
                                </td>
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
        ))}

      {/* CREDITORS (SUPPLIERS) LIST */}
      {khataMode === 'creditors' &&
        (visibleSuppliers.length === 0 ? (
          <div className="card-box" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
            {filterMode === 'due'
              ? 'No pending Supplier Payables right now!'
              : 'No supplier purchases or creditor records yet.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {visibleSuppliers.map((sup) => {
              const isOpen = expandedKey === sup.key;
              return (
                <div key={sup.key} className="card-box" style={{ padding: '16px' }}>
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
                      <strong style={{ fontSize: '1.05rem' }}>{sup.name}</strong>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {sup.phone !== '-' ? `Phone: ${sup.phone} • ` : ''}
                        {sup.bills.length} purchase / credit entry(s)
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: '2px' }}>
                        Total Credit / Purchased: {formatINR(sup.totalBilled)} | Paid: {formatINR(sup.totalPaid)}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                      <div style={{ textAlign: 'right', marginRight: '8px' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          PAYABLE DUE
                        </div>
                        <strong
                          style={{
                            fontSize: '1.15rem',
                            color: sup.totalDue > 0 ? 'var(--danger)' : 'var(--green-dark)',
                          }}
                        >
                          {formatINR(sup.totalDue)}
                        </strong>
                      </div>

                      {onCreatePurchase && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                          onClick={() => openAddCreditForSupplier(sup)}
                        >
                          + Add Bill / Credit
                        </button>
                      )}

                      {sup.totalDue > 0 && onRecordSupplierPayments && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openPaySupplier(sup)}
                        >
                          − Pay Supplier
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          downloadLedgerPdf(sup);
                          showToast('Supplier Ledger PDF downloaded!');
                        }}
                      >
                        Ledger PDF
                      </button>

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setExpandedKey(isOpen ? null : sup.key)}
                      >
                        {isOpen ? 'Hide Ledger ▲' : 'Supplier Ledger ▼'}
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
                        Creditor Statement / Ledger (Credit Taken &amp; Payments Made)
                      </strong>
                      <div className="table-wrap">
                        <table className="data-table" style={{ minWidth: '640px' }}>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Ref No.</th>
                              <th>Particulars &amp; Notes</th>
                              <th>File / Photo</th>
                              <th>You Got (Credit)</th>
                              <th>You Paid</th>
                              <th>Balance</th>
                              {onDeletePurchase && <th>Del</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {sup.ledgerEntries.map((row, idx) => (
                              <tr key={`${row.ref}-${idx}`}>
                                <td>{new Date(row.date).toLocaleDateString('en-IN')}</td>
                                <td>
                                  <strong>{row.ref}</strong>
                                </td>
                                <td>{row.particulars}</td>
                                <td>
                                  {row.attachment ? (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                                      onClick={() => openOrDownloadAttachment(row.attachment)}
                                    >
                                      View File
                                    </button>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td style={{ color: row.debit > 0 ? 'var(--danger)' : 'var(--text-light)', fontWeight: row.debit > 0 ? 700 : 400 }}>
                                  {row.debit > 0 ? formatINR(row.debit) : '-'}
                                </td>
                                <td style={{ color: row.credit > 0 ? 'var(--green-dark)' : 'var(--text-light)', fontWeight: row.credit > 0 ? 700 : 400 }}>
                                  {row.credit > 0 ? formatINR(row.credit) : '-'}
                                </td>
                                <td>
                                  <span className={`status-pill ${row.runningBalance > 0 ? 'status-out' : 'status-ok'}`}>
                                    {formatINR(row.runningBalance)} {row.runningBalance > 0 ? 'Cr' : ''}
                                  </span>
                                </td>
                                {onDeletePurchase && (
                                  <td>
                                    {row.rawPurchaseId ? (
                                      <button
                                        type="button"
                                        className="btn btn-danger btn-sm"
                                        onClick={() => {
                                          if (window.confirm(`Delete entry ${row.rawPurchaseId}?`)) {
                                            onDeletePurchase(row.rawPurchaseId);
                                          }
                                        }}
                                      >
                                        Del
                                      </button>
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* CUSTOMER (DEBTOR) PAYMENT MODAL */}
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
            style={{ width: '100%', maxWidth: '490px', maxHeight: '92vh', overflowY: 'auto', boxShadow: 'var(--shadow-lg)' }}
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
                <label>Notes / Remarks (optional)</label>
                <textarea
                  rows={2}
                  className="input-control"
                  placeholder="e.g., Half cash + half GPay screenshot attached"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label>Attach Screenshot / Photo / PDF (optional)</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => handleAttachFile(e, setPayAttachment)}
                  style={{ fontSize: '0.8rem' }}
                />
                {payAttachment && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--green-dark)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span>Attached: {payAttachment.name}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 6px', fontSize: '0.72rem' }}
                      onClick={() => setPayAttachment(null)}
                    >
                      Remove
                    </button>
                  </div>
                )}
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

      {/* SUPPLIER (CREDITOR) PAYMENT MODAL */}
      {payModalSupplier && (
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
          onClick={() => setPayModalSupplier(null)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '490px', maxHeight: '92vh', overflowY: 'auto', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.15rem' }}>Pay Supplier / Creditor (Cash + UPI)</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPayModalSupplier(null)}
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="alert alert-info" style={{ marginBottom: '14px' }}>
              Supplier: <strong>{payModalSupplier.name}</strong>
              <br />
              Total Pending Payable: <strong>{formatINR(payModalSupplier.totalDue)}</strong>
            </div>

            <form onSubmit={handleSaveSupplierPayment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-field">
                  <label>Cash Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder="Type Cash ₹"
                    value={supPayCash}
                    onChange={(e) => setSupPayCash(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-field">
                  <label>UPI / Bank Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    placeholder="Type UPI/NEFT ₹"
                    value={supPayUpi}
                    onChange={(e) => setSupPayUpi(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                <span>
                  Total Paying: <strong style={{ color: 'var(--green-dark)' }}>{formatINR(supTotalEntering)}</strong>
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', padding: '2px 6px' }}
                    onClick={() => {
                      setSupPayCash(String(payModalSupplier.totalDue));
                      setSupPayUpi('');
                    }}
                  >
                    Fill All Cash
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', padding: '2px 6px' }}
                    onClick={() => {
                      setSupPayCash('');
                      setSupPayUpi(String(payModalSupplier.totalDue));
                    }}
                  >
                    Fill All UPI/Bank
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label>Apply Payment To</label>
                <select
                  className="select-control"
                  value={supTargetPurId}
                  onChange={(e) => setSupTargetPurId(e.target.value)}
                >
                  <option value="AUTO">Auto (Oldest Unpaid Invoices First)</option>
                  {payModalSupplier.bills
                    .filter((b) => b.purDue > 0)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.invoiceNo ? `${b.invoiceNo} (${b.id})` : b.id} (Due: {formatINR(b.purDue)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="form-field">
                <label>Notes / Remarks (optional)</label>
                <textarea
                  rows={2}
                  className="input-control"
                  placeholder="e.g., NEFT ref / RTGS / Cash given to driver"
                  value={supPayNote}
                  onChange={(e) => setSupPayNote(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label>Attach Payment Screenshot / Receipt / PDF (optional)</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => handleAttachFile(e, setSupPayAttachment)}
                  style={{ fontSize: '0.8rem' }}
                />
                {supPayAttachment && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--green-dark)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span>Attached: {supPayAttachment.name}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 6px', fontSize: '0.72rem' }}
                      onClick={() => setSupPayAttachment(null)}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={savingSupPay}>
                  {savingSupPay ? 'Recording...' : 'Save Supplier Payment'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPayModalSupplier(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMAGE ATTACHMENT LIGHTBOX */}
      {previewAttachment && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(16, 24, 20, 0.78)',
            zIndex: 98,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '640px', textAlign: 'center', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <strong style={{ fontSize: '0.95rem' }}>{previewAttachment.name}</strong>
              <div style={{ display: 'flex', gap: '8px' }}>
                <a
                  href={previewAttachment.dataUrl}
                  download={previewAttachment.name || 'attachment.jpg'}
                  className="btn btn-secondary btn-sm"
                >
                  Download
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPreviewAttachment(null)}
                >
                  <CloseIcon size={18} />
                </button>
              </div>
            </div>
            <img
              src={previewAttachment.dataUrl}
              alt={previewAttachment.name}
              style={{ maxWidth: '100%', maxHeight: '72vh', objectFit: 'contain', borderRadius: '8px' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}