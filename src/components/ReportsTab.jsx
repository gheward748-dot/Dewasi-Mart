import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR } from '../context/StoreContext';
import GmroiTab from './GmroiTab';

function csvCell(value = '') {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatPdfRs(amount) {
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount) || 0));
  return `Rs. ${formatted}`;
}

export default function ReportsTab({
  products,
  categoriesList = [],
  orders,
  purchases,
  returns,
  expenses,
  inventorySnapshots = [],
  accountingSettings = {},
  onSaveAccountingSettings,
  onBulkSetCategoryGst,
  showToast,
}) {
  const [subReport, setSubReport] = useState('gmroi');
  const [editingAcct, setEditingAcct] = useState(false);
  const [savingAcct, setSavingAcct] = useState(false);
  const [acctForm, setAcctForm] = useState({
    openingCash: String(accountingSettings.openingCash ?? 0),
    openingBank: String(accountingSettings.openingBank ?? 0),
    furnitureAssets: String(accountingSettings.furnitureAssets ?? 0),
    equipmentAssets: String(accountingSettings.equipmentAssets ?? 0),
    otherAssets: String(accountingSettings.otherAssets ?? 0),
    bankLoans: String(accountingSettings.bankLoans ?? 0),
    otherLiabilities: String(accountingSettings.otherLiabilities ?? 0),
    openingCapital: String(accountingSettings.openingCapital ?? 0),
  });

  useEffect(() => {
    setAcctForm({
      openingCash: String(accountingSettings.openingCash ?? 0),
      openingBank: String(accountingSettings.openingBank ?? 0),
      furnitureAssets: String(accountingSettings.furnitureAssets ?? 0),
      equipmentAssets: String(accountingSettings.equipmentAssets ?? 0),
      otherAssets: String(accountingSettings.otherAssets ?? 0),
      bankLoans: String(accountingSettings.bankLoans ?? 0),
      otherLiabilities: String(accountingSettings.otherLiabilities ?? 0),
      openingCapital: String(accountingSettings.openingCapital ?? 0),
    });
  }, [accountingSettings]);

  const productCostMap = useMemo(() => {
    const m = {};
    products.forEach((p) => {
      m[p.id] = Number(p.purchasePrice || 0);
    });
    return m;
  }, [products]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Cancelled'),
    [orders]
  );

  const totalSalesReturns = useMemo(
    () => returns.reduce((s, r) => s + (Number(r.total) || 0), 0),
    [returns]
  );

  const totalReturnedCost = useMemo(
    () =>
      returns.reduce(
        (s, r) =>
          s +
          (r.items || []).reduce((isum, i) => {
            const unitCost =
              Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
            return isum + unitCost * (Number(i.quantity) || 0);
          }, 0),
        0
      ),
    [returns, productCostMap]
  );

  const billWiseRows = useMemo(() => {
    return activeOrders.map((o) => {
      const sale = Number(o.total) || 0;
      const cost = (o.items || []).reduce((sum, i) => {
        const unitCost =
          Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
        return sum + unitCost * (Number(i.quantity) || 0);
      }, 0);
      const returnAmt = Number(o.returnCreditApplied) || 0;
      const netSale = Math.max(0, sale - returnAmt);
      const profit = netSale - cost;
      const margin = netSale > 0 ? (profit / netSale) * 100 : 0;
      return {
        id: o.id,
        date: o.createdAt,
        customer: o.customer?.name || 'Walk-in',
        sale: netSale,
        cost,
        profit,
        margin,
      };
    });
  }, [activeOrders, productCostMap]);

  const itemWiseRows = useMemo(() => {
    const map = {};
    activeOrders.forEach((o) => {
      (o.items || []).forEach((i) => {
        const key = i.productId || i.name;
        const qty = Number(i.quantity) || 0;
        const sales = (Number(i.price) || 0) * qty;
        const unitCost =
          Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
        const cost = unitCost * qty;

        if (!map[key]) {
          map[key] = { name: i.name, unit: i.unit || '', qty: 0, sales: 0, cost: 0 };
        }
        map[key].qty += qty;
        map[key].sales += sales;
        map[key].cost += cost;
      });
    });

    returns.forEach((r) => {
      (r.items || []).forEach((i) => {
        const key = i.productId || i.name;
        if (!map[key]) return;
        const qty = Number(i.quantity) || 0;
        const unitCost =
          Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
        map[key].qty = Math.max(0, map[key].qty - qty);
        map[key].sales = Math.max(0, map[key].sales - (Number(i.price) || 0) * qty);
        map[key].cost = Math.max(0, map[key].cost - unitCost * qty);
      });
    });

    return Object.values(map)
      .map((row) => ({
        ...row,
        profit: row.sales - row.cost,
        margin: row.sales > 0 ? ((row.sales - row.cost) / row.sales) * 100 : 0,
      }))
      .sort((a, b) => b.profit - a.profit);
  }, [activeOrders, returns, productCostMap]);

  const partyWiseRows = useMemo(() => {
    const map = {};
    activeOrders.forEach((o) => {
      const cleanPhone = String(o.customer?.phone || '').replace(/\D/g, '');
      const name = (o.customer?.name || 'Walk-in Customer').trim();
      const key = cleanPhone.length >= 10 ? cleanPhone.slice(-10) : name.toLowerCase();
      if (!map[key]) {
        map[key] = {
          name,
          phone: cleanPhone.length >= 10 ? cleanPhone.slice(-10) : o.customer?.phone || '-',
          bills: 0,
          sales: 0,
          cost: 0,
          paid: 0,
          due: 0,
        };
      }
      const total = Number(o.total) || 0;
      const hasPaid = o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
      const paid = hasPaid ? Number(o.paidAmount) || 0 : 0;
      const ret = Number(o.returnCreditApplied) || 0;
      const cost = (o.items || []).reduce((s, i) => {
        const unitCost =
          Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
        return s + unitCost * (Number(i.quantity) || 0);
      }, 0);

      map[key].bills += 1;
      map[key].sales += Math.max(0, total - ret);
      map[key].cost += cost;
      map[key].paid += paid;
      if (
        hasPaid ||
        o.paymentMethod === 'Udhaar / Credit' ||
        o.paymentMethod === 'Payment Pending' ||
        o.source === 'Shop Counter'
      ) {
        map[key].due += Math.max(0, total - paid - ret);
      }
    });

    return Object.values(map)
      .map((row) => ({
        ...row,
        profit: row.sales - row.cost,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [activeOrders, productCostMap]);

  const monthlyChartData = useMemo(() => {
    const map = {};
    activeOrders.forEach((o) => {
      const d = new Date(o.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      if (!map[key]) map[key] = { key, label, sales: 0, cost: 0 };
      const cost = (o.items || []).reduce((s, i) => {
        const unitCost =
          Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
        return s + unitCost * (Number(i.quantity) || 0);
      }, 0);
      map[key].sales += Math.max(0, (Number(o.total) || 0) - (Number(o.returnCreditApplied) || 0));
      map[key].cost += cost;
    });

    return Object.values(map)
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-6)
      .map((m) => ({ ...m, profit: m.sales - m.cost }));
  }, [activeOrders, productCostMap]);

  const topStockLockedItems = useMemo(() => {
    return products
      .map((p) => ({
        id: p.id,
        name: p.name,
        stock: Number(p.stock) || 0,
        purchasePrice: Number(p.purchasePrice) || 0,
        value: Math.max(0, Number(p.stock) || 0) * (Number(p.purchasePrice) || 0),
      }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [products]);

  const financials = useMemo(() => {
    const grossSales = activeOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const totalDiscountsGiven = activeOrders.reduce(
      (s, o) => s + (Number(o.discount) || 0) + (Number(o.itemDiscountTotal) || 0),
      0
    );
    const netSales = Math.max(0, grossSales - totalSalesReturns);

    const grossCogs = activeOrders.reduce(
      (s, o) =>
        s +
        (o.items || []).reduce((isum, i) => {
          const unitCost =
            Number(i.costPrice) > 0 ? Number(i.costPrice) : productCostMap[i.productId] || 0;
          return isum + unitCost * (Number(i.quantity) || 0);
        }, 0),
      0
    );
    const netCogs = Math.max(0, grossCogs - totalReturnedCost);
    const grossProfit = netSales - netCogs;

    const totalPurchases = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);

    const expenseByCategory = {};
    let shopExpenses = 0;
    expenses
      .filter((e) => e.type === 'Expense')
      .forEach((e) => {
        const cat = e.category || 'Shop Expense';
        const amt = Math.max(0, Number(e.amount) || 0);
        expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amt;
        shopExpenses += amt;
      });

    const netProfit = grossProfit - shopExpenses;

    const stockAtCost = products.reduce(
      (s, p) => s + Math.max(0, Number(p.stock) || 0) * (Number(p.purchasePrice) || 0),
      0
    );
    const stockAtSale = products.reduce(
      (s, p) => s + Math.max(0, Number(p.stock) || 0) * (Number(p.price) || 0),
      0
    );

    const openingCash = Number(accountingSettings.openingCash) || 0;
    const openingBank = Number(accountingSettings.openingBank) || 0;
    const furnitureAssets = Number(accountingSettings.furnitureAssets) || 0;
    const equipmentAssets = Number(accountingSettings.equipmentAssets) || 0;
    const otherAssets = Number(accountingSettings.otherAssets) || 0;
    const totalFixedAssets = furnitureAssets + equipmentAssets + otherAssets;

    const bankLoans = Number(accountingSettings.bankLoans) || 0;
    const otherLiabilities = Number(accountingSettings.otherLiabilities) || 0;
    const openingCapital = Number(accountingSettings.openingCapital) || 0;

    const isBank = (str = '') => {
      const s = String(str).toLowerCase();
      return s.includes('upi') || s.includes('bank') || s.includes('gpay') || s.includes('phonepe');
    };

    let cashInHand = openingCash;
    let bankBalance = openingBank;
    let salesCashInflow = 0;
    let purchaseCashOutflow = 0;
    let returnCashOutflow = 0;

    activeOrders.forEach((o) => {
      const hasSplit = o.cashPaid !== undefined || o.upiPaid !== undefined;
      if (hasSplit) {
        const cAmt = Math.max(0, Number(o.cashPaid) || 0);
        const uAmt = Math.max(0, Number(o.upiPaid) || 0);
        salesCashInflow += cAmt + uAmt;
        cashInHand += cAmt;
        bankBalance += uAmt;
      } else {
        const hasPaid = o.paidAmount !== undefined && o.paidAmount !== null && o.paidAmount !== '';
        const totalPaid = hasPaid ? Math.max(0, Number(o.paidAmount) || 0) : 0;
        const histSum = (o.paymentHistory || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
        const initPaid = Math.max(0, totalPaid - histSum);
        if (initPaid > 0) {
          salesCashInflow += initPaid;
          if (isBank(o.paymentMethod)) bankBalance += initPaid;
          else cashInHand += initPaid;
        }
      }

      (o.paymentHistory || []).forEach((p) => {
        if (p.cashAmount !== undefined || p.upiAmount !== undefined) {
          const pc = Math.max(0, Number(p.cashAmount) || 0);
          const pu = Math.max(0, Number(p.upiAmount) || 0);
          salesCashInflow += pc + pu;
          cashInHand += pc;
          bankBalance += pu;
        } else {
          const amt = Number(p.amount) || 0;
          salesCashInflow += amt;
          if (isBank(p.method)) bankBalance += amt;
          else cashInHand += amt;
        }
      });
    });

    purchases.forEach((pur) => {
      const paid = Math.max(0, Number(pur.paidAmount) || 0);
      purchaseCashOutflow += paid;
      if (isBank(pur.paymentMethod)) bankBalance -= paid;
      else cashInHand -= paid;
    });

    returns.forEach((ret) => {
      if (ret.refundMode === 'Cash Refund') {
        const amt = Number(ret.total) || 0;
        returnCashOutflow += amt;
        cashInHand -= amt;
      } else if (ret.refundMode === 'UPI / Bank Refund') {
        const amt = Number(ret.total) || 0;
        returnCashOutflow += amt;
        bankBalance -= amt;
      }
    });

    let capitalIn = 0;
    let ownerDrawings = 0;
    expenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      if (e.type === 'Bank Deposit') {
        cashInHand -= amt;
        bankBalance += amt;
      } else if (e.type === 'Cash In') {
        capitalIn += amt;
        if (e.mode === 'UPI / Bank') bankBalance += amt;
        else cashInHand += amt;
      } else if (e.type === 'Owner Drawing') {
        ownerDrawings += amt;
        if (e.mode === 'UPI / Bank') bankBalance -= amt;
        else cashInHand -= amt;
      } else {
        if (e.mode === 'UPI / Bank') bankBalance -= amt;
        else cashInHand -= amt;
      }
    });

    const receivablesUdhaar = partyWiseRows.reduce((s, r) => s + r.due, 0);
    const payablesSuppliers = purchases.reduce(
      (s, p) => s + Math.max(0, (Number(p.total) || 0) - (Number(p.paidAmount) || 0)),
      0
    );

    const totalCurrentAssets = cashInHand + bankBalance + stockAtCost + receivablesUdhaar;
    const totalAssets = totalFixedAssets + totalCurrentAssets;

    const totalCurrentLiabilities = payablesSuppliers;
    const totalLongTermLiabilities = bankLoans + otherLiabilities;
    const totalOutsideLiabilities = totalCurrentLiabilities + totalLongTermLiabilities;

    const totalRecordedEquity = openingCapital + capitalIn + netProfit - ownerDrawings;
    const openingStockAndAdjustment = totalAssets - totalOutsideLiabilities - totalRecordedEquity;
    const totalOwnerEquity = totalRecordedEquity + openingStockAndAdjustment;

    const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
    const netMarginPct = netSales > 0 ? (netProfit / netSales) * 100 : 0;
    const expenseRatioPct = netSales > 0 ? (shopExpenses / netSales) * 100 : 0;

    const currentRatio =
      totalCurrentLiabilities > 0 ? totalCurrentAssets / totalCurrentLiabilities : null;
    const quickAssets = cashInHand + bankBalance + receivablesUdhaar;
    const quickRatio =
      totalCurrentLiabilities > 0 ? quickAssets / totalCurrentLiabilities : null;
    const workingCapital = totalCurrentAssets - totalCurrentLiabilities;

    const allDates = activeOrders.map((o) => new Date(o.createdAt).getTime()).filter(Boolean);
    const earliestMs = allDates.length > 0 ? Math.min(...allDates) : Date.now();
    const activeDays = Math.max(30, Math.round((Date.now() - earliestMs) / (1000 * 60 * 60 * 24)));

    const inventoryTurnover = stockAtCost > 0 ? netCogs / stockAtCost : null;
    const stockDays = netCogs > 0 ? (stockAtCost / netCogs) * activeDays : null;

    const udhaarToSalesPct = netSales > 0 ? (receivablesUdhaar / netSales) * 100 : 0;
    const debtorDays = netSales > 0 ? (receivablesUdhaar / netSales) * activeDays : null;

    const capitalEmployed = Math.max(0, totalAssets - totalCurrentLiabilities);
    const rocePct = capitalEmployed > 0 ? (netProfit / capitalEmployed) * 100 : 0;
    const breakEvenSales = grossMarginPct > 0 ? shopExpenses / (grossMarginPct / 100) : null;

    return {
      grossSales,
      totalDiscountsGiven,
      totalSalesReturns,
      netSales,
      netCogs,
      grossProfit,
      totalPurchases,
      expenseByCategory,
      shopExpenses,
      netProfit,
      stockAtCost,
      stockAtSale,
      openingCash,
      openingBank,
      furnitureAssets,
      equipmentAssets,
      otherAssets,
      totalFixedAssets,
      bankLoans,
      otherLiabilities,
      openingCapital,
      cashInHand,
      bankBalance,
      salesCashInflow,
      purchaseCashOutflow,
      returnCashOutflow,
      capitalIn,
      ownerDrawings,
      receivablesUdhaar,
      payablesSuppliers,
      totalCurrentAssets,
      totalAssets,
      totalCurrentLiabilities,
      totalLongTermLiabilities,
      totalOutsideLiabilities,
      openingStockAndAdjustment,
      totalOwnerEquity,
      grossMarginPct,
      netMarginPct,
      expenseRatioPct,
      currentRatio,
      quickRatio,
      workingCapital,
      activeDays,
      inventoryTurnover,
      stockDays,
      udhaarToSalesPct,
      debtorDays,
      rocePct,
      breakEvenSales,
    };
  }, [
    activeOrders,
    totalSalesReturns,
    totalReturnedCost,
    productCostMap,
    purchases,
    expenses,
    products,
    accountingSettings,
    partyWiseRows,
  ]);

  const handleSaveAcct = async (e) => {
    e.preventDefault();
    setSavingAcct(true);
    try {
      await onSaveAccountingSettings({
        openingCash: Math.max(0, Number(acctForm.openingCash) || 0),
        openingBank: Math.max(0, Number(acctForm.openingBank) || 0),
        furnitureAssets: Math.max(0, Number(acctForm.furnitureAssets) || 0),
        equipmentAssets: Math.max(0, Number(acctForm.equipmentAssets) || 0),
        otherAssets: Math.max(0, Number(acctForm.otherAssets) || 0),
        bankLoans: Math.max(0, Number(acctForm.bankLoans) || 0),
        otherLiabilities: Math.max(0, Number(acctForm.otherLiabilities) || 0),
        openingCapital: Math.max(0, Number(acctForm.openingCapital) || 0),
      });
      setEditingAcct(false);
    } finally {
      setSavingAcct(false);
    }
  };

  const handleAutoBalanceCapital = () => {
    const assetsSum =
      (Number(acctForm.openingCash) || 0) +
      (Number(acctForm.openingBank) || 0) +
      (Number(acctForm.furnitureAssets) || 0) +
      (Number(acctForm.equipmentAssets) || 0) +
      (Number(acctForm.otherAssets) || 0);
    const loansSum =
      (Number(acctForm.bankLoans) || 0) + (Number(acctForm.otherLiabilities) || 0);
    setAcctForm((prev) => ({
      ...prev,
      openingCapital: String(Math.max(0, assetsSum - loansSum)),
    }));
  };

  const handleDownloadFinancialPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 36;
    let y = 42;

    const lineRow = (label, val, bold = false, indent = 0) => {
      if (y > 770) {
        doc.addPage();
        y = 42;
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 10 : 9.2);
      doc.setTextColor(27, 32, 29);
      doc.text(label, margin + indent, y);
      doc.text(val, pageW - margin, y, { align: 'right' });
      y += 16;
    };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(21, 128, 61);
    doc.text('DEWASI MART - FINANCIAL REPORT (P&L & BALANCE SHEET)', margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 101, 95);
    doc.text(
      `${STORE_CONTACT_PLACEHOLDERS.address} | Generated: ${new Date().toLocaleDateString('en-IN')}`,
      margin,
      y
    );
    y += 12;
    doc.setDrawColor(21, 128, 61);
    doc.line(margin, y, pageW - margin, y);
    y += 20;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(21, 128, 61);
    doc.text('1. TRADING & PROFIT & LOSS ACCOUNT (P&L)', margin, y);
    y += 18;

    lineRow('Gross Sales (Non-Cancelled)', formatPdfRs(financials.grossSales));
    lineRow('Less: Sales Returns', `- ${formatPdfRs(financials.totalSalesReturns)}`, false, 12);
    lineRow('Net Sales', formatPdfRs(financials.netSales), true);
    lineRow('Less: Cost of Goods Sold (COGS)', `- ${formatPdfRs(financials.netCogs)}`, false, 12);
    lineRow(
      `Gross Profit (${financials.grossMarginPct.toFixed(1)}% Margin)`,
      formatPdfRs(financials.grossProfit),
      true
    );
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Operating Expenses Breakdown:', margin, y);
    y += 15;
    const expEntries = Object.entries(financials.expenseByCategory);
    if (expEntries.length === 0) {
      lineRow('No Operating Expenses Recorded', 'Rs. 0', false, 12);
    } else {
      expEntries.forEach(([cat, amt]) => lineRow(cat, `- ${formatPdfRs(amt)}`, false, 12));
    }
    lineRow('Total Operating Expenses', `- ${formatPdfRs(financials.shopExpenses)}`, true);
    lineRow(
      `NET PROFIT / (LOSS) (${financials.netMarginPct.toFixed(1)}%)`,
      formatPdfRs(financials.netProfit),
      true
    );

    y += 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(21, 128, 61);
    doc.text('2. BALANCE SHEET', margin, y);
    y += 18;

    doc.setFontSize(10);
    doc.setTextColor(27, 32, 29);
    doc.text('ASSETS', margin, y);
    y += 15;
    lineRow('Shop Furniture & Racks', formatPdfRs(financials.furnitureAssets), false, 12);
    lineRow('Computer, Printer & Equipment', formatPdfRs(financials.equipmentAssets), false, 12);
    lineRow('Other Fixed Assets / Deposits', formatPdfRs(financials.otherAssets), false, 12);
    lineRow('Cash In Hand (Drawer)', formatPdfRs(financials.cashInHand), false, 12);
    lineRow('UPI / Bank Balance', formatPdfRs(financials.bankBalance), false, 12);
    lineRow('Closing Inventory Stock (at Cost)', formatPdfRs(financials.stockAtCost), false, 12);
    lineRow('Sundry Debtors (Market Udhaar Due)', formatPdfRs(financials.receivablesUdhaar), false, 12);
    lineRow('TOTAL ASSETS', formatPdfRs(financials.totalAssets), true);

    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('LIABILITIES & OWNER EQUITY', margin, y);
    y += 15;
    lineRow('Bank / Business Loans', formatPdfRs(financials.bankLoans), false, 12);
    lineRow('Other Liabilities / Bills Payable', formatPdfRs(financials.otherLiabilities), false, 12);
    lineRow('Sundry Creditors (Supplier Due)', formatPdfRs(financials.payablesSuppliers), false, 12);
    lineRow('Opening Capital + Cash Added', formatPdfRs(financials.openingCapital + financials.capitalIn), false, 12);
    lineRow('Net Profit Retained', formatPdfRs(financials.netProfit), false, 12);
    lineRow('Less: Owner Withdrawals', `- ${formatPdfRs(financials.ownerDrawings)}`, false, 12);
    if (Math.abs(financials.openingStockAndAdjustment) >= 1) {
      lineRow('Existing Inventory / Opening Equity', formatPdfRs(financials.openingStockAndAdjustment), false, 12);
    }
    lineRow('TOTAL LIABILITIES & CAPITAL', formatPdfRs(financials.totalAssets), true);

    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(21, 128, 61);
    doc.text('3. KEY ACCOUNTING RATIOS', margin, y);
    y += 18;
    lineRow('Gross Margin %', `${financials.grossMarginPct.toFixed(1)}%`);
    lineRow('Net Profit Margin %', `${financials.netMarginPct.toFixed(1)}%`);
    lineRow('Operating Expense Ratio', `${financials.expenseRatioPct.toFixed(1)}%`);
    lineRow('Net Working Capital', formatPdfRs(financials.workingCapital));
    lineRow('Current Ratio', financials.currentRatio ? `${financials.currentRatio.toFixed(2)}x` : 'N/A (No Supplier Debt)');
    lineRow('Break-Even Sales Needed', financials.breakEvenSales ? formatPdfRs(financials.breakEvenSales) : 'Set Purchase Costs');

    doc.save('Dewasi-Mart-Financial-Report.pdf');
    showToast('Downloaded CA Financial Report PDF!');
  };

  const maxChartVal = Math.max(1, ...monthlyChartData.map((m) => m.sales));

  return (
    <div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          marginBottom: '18px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {[
            { id: 'gmroi', label: 'GMROI Insights' },
            { id: 'overview', label: 'P&L & Monthly Chart' },
            { id: 'balancesheet', label: 'Balance Sheet' },
            { id: 'ratios', label: 'Accounting Ratios & Insights' },
            { id: 'billwise', label: 'Bill-Wise Profit' },
            { id: 'itemwise', label: 'Item-Wise Profit' },
            { id: 'partywise', label: 'Party-Wise Profit' },
            { id: 'cashflow', label: 'Cash Flow & Stock Value' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`btn btn-sm ${subReport === tab.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSubReport(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleDownloadFinancialPdf}
        >
          Download P&amp;L &amp; Balance Sheet PDF
        </button>
      </div>

      {subReport === 'gmroi' && (
        <GmroiTab
          products={products}
          categoriesList={categoriesList}
          orders={orders}
          returns={returns}
          inventorySnapshots={inventorySnapshots}
          onBulkSetCategoryGst={onBulkSetCategoryGst}
          showToast={showToast}
        />
      )}

      {subReport === 'overview' && (
        <>
          <div className="admin-stats" style={{ marginTop: 0 }}>
            <div className="stat-card">
              <span>Net Sales (After Returns)</span>
              <strong>{formatINR(financials.netSales)}</strong>
            </div>
            <div className="stat-card">
              <span>Gross Profit ({financials.grossMarginPct.toFixed(1)}%)</span>
              <strong style={{ color: 'var(--green-dark)' }}>{formatINR(financials.grossProfit)}</strong>
            </div>
            <div className="stat-card">
              <span>Total Shop Expenses</span>
              <strong style={{ color: 'var(--danger)' }}>{formatINR(financials.shopExpenses)}</strong>
            </div>
            <div className="stat-card">
              <span>Net Profit ({financials.netMarginPct.toFixed(1)}%)</span>
              <strong style={{ color: financials.netProfit >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
                {formatINR(financials.netProfit)}
              </strong>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: '16px',
              marginBottom: '16px',
            }}
          >
            <div className="card-box">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '10px' }}>
                Trading &amp; Profit &amp; Loss Account (P&amp;L)
              </h3>
              <table className="specs-table" style={{ marginTop: 0 }}>
                <tbody>
                  <tr>
                    <td>Gross Sales</td>
                    <td><strong>{formatINR(financials.grossSales)}</strong></td>
                  </tr>
                  <tr>
                    <td>Less: Sales Returns</td>
                    <td style={{ color: 'var(--danger)' }}>- {formatINR(financials.totalSalesReturns)}</td>
                  </tr>
                  <tr style={{ background: 'var(--surface)' }}>
                    <td><strong>Net Sales</strong></td>
                    <td><strong>{formatINR(financials.netSales)}</strong></td>
                  </tr>
                  <tr>
                    <td>Less: Cost of Goods Sold (COGS)</td>
                    <td style={{ color: 'var(--danger)' }}>- {formatINR(financials.netCogs)}</td>
                  </tr>
                  <tr style={{ background: 'var(--green-soft)' }}>
                    <td><strong>Gross Profit</strong></td>
                    <td><strong style={{ color: 'var(--green-dark)' }}>{formatINR(financials.grossProfit)}</strong></td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ background: 'var(--surface)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      INDIRECT / OPERATING EXPENSES (FROM CASH BOOK)
                    </td>
                  </tr>
                  {Object.keys(financials.expenseByCategory).length === 0 ? (
                    <tr>
                      <td style={{ color: 'var(--text-muted)' }}>No expenses added yet</td>
                      <td>₹0</td>
                    </tr>
                  ) : (
                    Object.entries(financials.expenseByCategory).map(([cat, amt]) => (
                      <tr key={cat}>
                        <td>{cat}</td>
                        <td style={{ color: 'var(--danger)' }}>- {formatINR(amt)}</td>
                      </tr>
                    ))
                  )}
                  <tr>
                    <td><strong>Total Shop Expenses</strong></td>
                    <td style={{ color: 'var(--danger)' }}><strong>- {formatINR(financials.shopExpenses)}</strong></td>
                  </tr>
                  <tr style={{ background: financials.netProfit >= 0 ? 'var(--green-soft)' : 'var(--danger-soft)' }}>
                    <td><strong>NET SHOP PROFIT / (LOSS)</strong></td>
                    <td>
                      <strong style={{ fontSize: '1.1rem', color: financials.netProfit >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
                        {formatINR(financials.netProfit)}
                      </strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="card-box">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>
                Monthly Sales vs Gross Profit Chart
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Set Purchase Price (Cost) on every product for exact profit tracking.
              </p>

              {monthlyChartData.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No sales data yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {monthlyChartData.map((m) => {
                    const salesPct = Math.max(4, Math.round((m.sales / maxChartVal) * 100));
                    const profitPct = Math.max(2, Math.round((Math.max(0, m.profit) / maxChartVal) * 100));
                    return (
                      <div key={m.key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '4px' }}>
                          <strong>{m.label}</strong>
                          <span>
                            Sales: <strong>{formatINR(m.sales)}</strong> &bull; Profit:{' '}
                            <strong style={{ color: m.profit >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
                              {formatINR(m.profit)}
                            </strong>
                          </span>
                        </div>
                        <div style={{ background: 'var(--surface-alt)', borderRadius: '6px', padding: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ width: `${salesPct}%`, height: '12px', background: '#166534', borderRadius: '4px' }} />
                          <div style={{ width: `${profitPct}%`, height: '10px', background: '#f59e0b', borderRadius: '4px' }} />
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ display: 'flex', gap: '16px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    <span>
                      <span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#166534', borderRadius: '2px', marginRight: '5px' }} />
                      Sales
                    </span>
                    <span>
                      <span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#f59e0b', borderRadius: '2px', marginRight: '5px' }} />
                      Gross Profit
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {subReport === 'balancesheet' && (
        <div className="card-box">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <div>
              <h3 style={{ fontSize: '1.2rem' }}>DEWASI MART &mdash; Balance Sheet</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Collects Fixed Assets, Opening Cash/Bank, Live Stock at Cost, Debtors, Supplier Payables, Loans &amp; Capital.
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${editingAcct ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => setEditingAcct(!editingAcct)}
            >
              {editingAcct ? 'Close Editor' : 'Edit Assets, Loans & Capital'}
            </button>
          </div>

          {editingAcct && (
            <form
              onSubmit={handleSaveAcct}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--green)',
                borderRadius: 'var(--radius-sm)',
                padding: '16px',
                marginBottom: '20px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <strong style={{ fontSize: '0.96rem' }}>
                  Enter Your Shop&apos;s Fixed Assets, Opening Balances &amp; Loans
                </strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAutoBalanceCapital}
                >
                  Auto-Calculate Opening Capital
                </button>
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label>Opening Cash in Drawer (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.openingCash}
                    onChange={(e) => setAcctForm({ ...acctForm, openingCash: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Opening Bank / UPI Balance (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.openingBank}
                    onChange={(e) => setAcctForm({ ...acctForm, openingBank: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Shop Racks, Counters &amp; Furniture (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.furnitureAssets}
                    onChange={(e) => setAcctForm({ ...acctForm, furnitureAssets: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Computer, Printer &amp; Tools (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.equipmentAssets}
                    onChange={(e) => setAcctForm({ ...acctForm, equipmentAssets: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Vehicle / Security Deposit / Other Assets (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.otherAssets}
                    onChange={(e) => setAcctForm({ ...acctForm, otherAssets: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Bank / Mudra / Business Loans (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.bankLoans}
                    onChange={(e) => setAcctForm({ ...acctForm, bankLoans: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Other Liabilities / Unpaid Bills (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.otherLiabilities}
                    onChange={(e) => setAcctForm({ ...acctForm, otherLiabilities: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Owner Opening Capital Invested (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-control"
                    value={acctForm.openingCapital}
                    onChange={(e) => setAcctForm({ ...acctForm, openingCapital: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingAcct}>
                  {savingAcct ? 'Saving...' : 'Save to Cloud Balance Sheet'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingAcct(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '20px' }}>
            <div>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '8px', color: 'var(--green-dark)' }}>
                ASSETS (What Your Shop Owns)
              </h4>
              <table className="specs-table" style={{ marginTop: 0 }}>
                <tbody>
                  <tr>
                    <td colSpan={2} style={{ background: 'var(--surface)', fontWeight: 700, fontSize: '0.78rem' }}>
                      FIXED ASSETS
                    </td>
                  </tr>
                  <tr>
                    <td>Shop Furniture &amp; Racks</td>
                    <td><strong>{formatINR(financials.furnitureAssets)}</strong></td>
                  </tr>
                  <tr>
                    <td>Computer, Printer &amp; Equipment</td>
                    <td><strong>{formatINR(financials.equipmentAssets)}</strong></td>
                  </tr>
                  <tr>
                    <td>Vehicle / Deposits / Other Assets</td>
                    <td><strong>{formatINR(financials.otherAssets)}</strong></td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ background: 'var(--surface)', fontWeight: 700, fontSize: '0.78rem' }}>
                      CURRENT ASSETS (LIVE FROM SHOP)
                    </td>
                  </tr>
                  <tr>
                    <td>Cash In Hand (Drawer)</td>
                    <td><strong>{formatINR(financials.cashInHand)}</strong></td>
                  </tr>
                  <tr>
                    <td>UPI / Bank Balance</td>
                    <td><strong>{formatINR(financials.bankBalance)}</strong></td>
                  </tr>
                  <tr>
                    <td>Closing Stock (at Purchase Cost)</td>
                    <td><strong>{formatINR(financials.stockAtCost)}</strong></td>
                  </tr>
                  <tr>
                    <td>Sundry Debtors (Customer Udhaar Due)</td>
                    <td><strong>{formatINR(financials.receivablesUdhaar)}</strong></td>
                  </tr>
                  <tr style={{ background: 'var(--green-soft)' }}>
                    <td><strong>TOTAL ASSETS</strong></td>
                    <td><strong style={{ color: 'var(--green-dark)', fontSize: '1.1rem' }}>{formatINR(financials.totalAssets)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '8px', color: 'var(--text)' }}>
                LIABILITIES &amp; OWNER&apos;S CAPITAL
              </h4>
              <table className="specs-table" style={{ marginTop: 0 }}>
                <tbody>
                  <tr>
                    <td colSpan={2} style={{ background: 'var(--surface)', fontWeight: 700, fontSize: '0.78rem' }}>
                      LIABILITIES (WHAT SHOP OWES)
                    </td>
                  </tr>
                  <tr>
                    <td>Bank / Business Loans</td>
                    <td><strong>{formatINR(financials.bankLoans)}</strong></td>
                  </tr>
                  <tr>
                    <td>Other Liabilities / Bills Payable</td>
                    <td><strong>{formatINR(financials.otherLiabilities)}</strong></td>
                  </tr>
                  <tr>
                    <td>Sundry Creditors (Supplier Due)</td>
                    <td><strong style={{ color: financials.payablesSuppliers > 0 ? 'var(--danger)' : 'var(--text)' }}>{formatINR(financials.payablesSuppliers)}</strong></td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ background: 'var(--surface)', fontWeight: 700, fontSize: '0.78rem' }}>
                      OWNER&apos;S CAPITAL / EQUITY ACCOUNT
                    </td>
                  </tr>
                  <tr>
                    <td>Opening Capital Invested</td>
                    <td><strong>{formatINR(financials.openingCapital)}</strong></td>
                  </tr>
                  <tr>
                    <td>(+) Additional Cash Capital Added</td>
                    <td style={{ color: 'var(--green-dark)' }}>+ {formatINR(financials.capitalIn)}</td>
                  </tr>
                  <tr>
                    <td>(+) Net Profit (from P&amp;L)</td>
                    <td style={{ color: financials.netProfit >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
                      {financials.netProfit >= 0 ? '+ ' : ''}{formatINR(financials.netProfit)}
                    </td>
                  </tr>
                  <tr>
                    <td>(−) Owner Withdrawals / Drawings</td>
                    <td style={{ color: 'var(--danger)' }}>- {formatINR(financials.ownerDrawings)}</td>
                  </tr>
                  {Math.abs(financials.openingStockAndAdjustment) >= 1 && (
                    <tr>
                      <td>Existing Catalog Stock / Opening Bal.</td>
                      <td>{formatINR(financials.openingStockAndAdjustment)}</td>
                    </tr>
                  )}
                  <tr style={{ background: 'var(--green-soft)' }}>
                    <td><strong>TOTAL LIABILITIES &amp; CAPITAL</strong></td>
                    <td><strong style={{ color: 'var(--green-dark)', fontSize: '1.1rem' }}>{formatINR(financials.totalAssets)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subReport === 'ratios' && (
        <div>
          <div className="admin-stats" style={{ marginTop: 0 }}>
            <div className="stat-card">
              <span>Gross Margin % (Target: 15-25%)</span>
              <strong style={{ color: financials.grossMarginPct >= 15 ? 'var(--green-dark)' : 'var(--amber)' }}>
                {financials.grossMarginPct.toFixed(1)}%
              </strong>
            </div>
            <div className="stat-card">
              <span>Net Profit Margin % (Target: 8%+)</span>
              <strong style={{ color: financials.netMarginPct >= 8 ? 'var(--green-dark)' : 'var(--danger)' }}>
                {financials.netMarginPct.toFixed(1)}%
              </strong>
            </div>
            <div className="stat-card">
              <span>Net Working Capital</span>
              <strong style={{ color: financials.workingCapital >= 0 ? 'var(--green-dark)' : 'var(--danger)' }}>
                {formatINR(financials.workingCapital)}
              </strong>
            </div>
            <div className="stat-card">
              <span>Break-Even Sales Needed</span>
              <strong>
                {financials.breakEvenSales !== null ? formatINR(financials.breakEvenSales) : 'Set Cost Price'}
              </strong>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '14px',
              marginBottom: '16px',
            }}
          >
            {[
              {
                title: '1. Current Ratio (Liquidity)',
                value:
                  financials.currentRatio !== null
                    ? `${financials.currentRatio.toFixed(2)}x`
                    : 'No Supplier Debt',
                status:
                  financials.currentRatio === null || financials.currentRatio >= 1.5
                    ? 'Healthy'
                    : financials.currentRatio >= 1
                    ? 'Watch'
                    : 'Risk',
                meaning:
                  'Current Assets divided by Supplier Payables. Above 1.5x means your shop can comfortably pay suppliers on time.',
              },
              {
                title: '2. Quick / Acid-Test Ratio',
                value:
                  financials.quickRatio !== null
                    ? `${financials.quickRatio.toFixed(2)}x`
                    : 'No Supplier Debt',
                status:
                  financials.quickRatio === null || financials.quickRatio >= 1
                    ? 'Healthy'
                    : 'Watch',
                meaning:
                  '(Cash + Bank + Debtors) vs Supplier Payables. Above 1.0x means you can pay suppliers without waiting to sell stock.',
              },
              {
                title: '3. Inventory Turnover & Stock Days',
                value:
                  financials.inventoryTurnover !== null
                    ? `${financials.inventoryTurnover.toFixed(2)}x (${Math.round(financials.stockDays)} days)`
                    : 'Add Cost & Stock',
                status:
                  financials.stockDays !== null && financials.stockDays <= 60 ? 'Healthy' : 'Watch',
                meaning:
                  `Estimates how fast stock converts to sales over ${financials.activeDays} days. Lower Stock Days means less cash trapped in shelves.`,
              },
              {
                title: '4. Udhaar Collection Days (DSO)',
                value:
                  financials.debtorDays !== null
                    ? `${Math.round(financials.debtorDays)} days (${financials.udhaarToSalesPct.toFixed(1)}% of sales)`
                    : '0 days',
                status:
                  financials.udhaarToSalesPct <= 20
                    ? 'Healthy'
                    : financials.udhaarToSalesPct <= 35
                    ? 'Watch'
                    : 'Risk',
                meaning:
                  'Shows how many days of sales are stuck in customer Udhaar. Keep Udhaar under 20% of sales & collect within 30 days.',
              },
              {
                title: '5. Operating Expense Ratio',
                value: `${financials.expenseRatioPct.toFixed(1)}%`,
                status:
                  financials.expenseRatioPct <= 10
                    ? 'Healthy'
                    : financials.expenseRatioPct <= 16
                    ? 'Watch'
                    : 'Risk',
                meaning:
                  'Rent, electricity, salary & tempo freight as % of Net Sales. Keep under 10% for strong hardware retail profitability.',
              },
              {
                title: '6. Return on Capital Employed (ROCE)',
                value: `${financials.rocePct.toFixed(1)}%`,
                status:
                  financials.rocePct >= 15 ? 'Healthy' : financials.rocePct >= 7 ? 'Watch' : 'Risk',
                meaning:
                  'Net Profit earned on total money invested in your shop. Should comfortably beat a 7% bank Fixed Deposit.',
              },
            ].map((r) => (
              <div key={r.title} className="card-box" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <strong style={{ fontSize: '0.94rem' }}>{r.title}</strong>
                  <span
                    className={`status-pill ${
                      r.status === 'Healthy'
                        ? 'status-ok'
                        : r.status === 'Watch'
                        ? 'status-low'
                        : 'status-out'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--green-dark)', marginBottom: '6px' }}>
                  {r.value}
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {r.meaning}
                </p>
              </div>
            ))}
          </div>

          {topStockLockedItems.length > 0 && (
            <div className="card-box">
              <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
                Top 5 Items Holding Your Cash (Highest Stock Value at Cost)
              </h3>
              <div className="table-wrap">
                <table className="data-table" style={{ minWidth: '480px' }}>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Qty in Stock</th>
                      <th>Purchase Rate</th>
                      <th>Cash Locked in Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topStockLockedItems.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.name}</strong></td>
                        <td>{item.stock}</td>
                        <td>{formatINR(item.purchasePrice)}</td>
                        <td><strong style={{ color: 'var(--green-dark)' }}>{formatINR(item.value)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {subReport === 'billwise' && (
        <div className="card-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '1.1rem' }}>Bill-Wise Profit Report ({billWiseRows.length})</h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                downloadCsv(
                  'dewasi-mart-billwise-profit.csv',
                  ['Bill ID', 'Date', 'Customer', 'Net Sale', 'Cost', 'Profit', 'Margin %'],
                  billWiseRows.map((r) => [
                    r.id,
                    new Date(r.date).toLocaleDateString('en-IN'),
                    r.customer,
                    r.sale,
                    r.cost,
                    r.profit,
                    r.margin.toFixed(1),
                  ])
                );
                showToast('Downloaded Bill-Wise Profit CSV');
              }}
            >
              Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bill ID</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Net Sale</th>
                  <th>Item Cost</th>
                  <th>Profit</th>
                  <th>Margin</th>
                </tr>
              </thead>
              <tbody>
                {billWiseRows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.id}</strong></td>
                    <td>{new Date(r.date).toLocaleDateString('en-IN')}</td>
                    <td>{r.customer}</td>
                    <td>{formatINR(r.sale)}</td>
                    <td>{formatINR(r.cost)}</td>
                    <td>
                      <span className={`status-pill ${r.profit >= 0 ? 'status-ok' : 'status-out'}`}>
                        {formatINR(r.profit)}
                      </span>
                    </td>
                    <td>{r.margin.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subReport === 'itemwise' && (
        <div className="card-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '1.1rem' }}>Item-Wise Profit Report ({itemWiseRows.length})</h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                downloadCsv(
                  'dewasi-mart-itemwise-profit.csv',
                  ['Item', 'Unit', 'Qty Sold', 'Sales', 'Cost', 'Profit', 'Margin %'],
                  itemWiseRows.map((r) => [
                    r.name,
                    r.unit,
                    r.qty,
                    r.sales,
                    r.cost,
                    r.profit,
                    r.margin.toFixed(1),
                  ])
                );
                showToast('Downloaded Item-Wise Profit CSV');
              }}
            >
              Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item Name</th>
                  <th>Net Qty Sold</th>
                  <th>Net Sales</th>
                  <th>Total Cost</th>
                  <th>Profit</th>
                  <th>Margin</th>
                </tr>
              </thead>
              <tbody>
                {itemWiseRows.map((r, idx) => (
                  <tr key={`${r.name}-${idx}`}>
                    <td>
                      <strong>{r.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.unit}</div>
                    </td>
                    <td>{r.qty}</td>
                    <td>{formatINR(r.sales)}</td>
                    <td>{formatINR(r.cost)}</td>
                    <td>
                      <span className={`status-pill ${r.profit >= 0 ? 'status-ok' : 'status-out'}`}>
                        {formatINR(r.profit)}
                      </span>
                    </td>
                    <td>{r.margin.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subReport === 'partywise' && (
        <div className="card-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '1.1rem' }}>Party-Wise Sales &amp; Profit ({partyWiseRows.length})</h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                downloadCsv(
                  'dewasi-mart-partywise-profit.csv',
                  ['Party Name', 'Phone', 'Bills', 'Net Sales', 'Cost', 'Profit', 'Due'],
                  partyWiseRows.map((r) => [r.name, r.phone, r.bills, r.sales, r.cost, r.profit, r.due])
                );
                showToast('Downloaded Party-Wise Profit CSV');
              }}
            >
              Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party / Customer</th>
                  <th>Bills</th>
                  <th>Net Sales</th>
                  <th>Cost</th>
                  <th>Profit Earned</th>
                  <th>Udhaar Due</th>
                </tr>
              </thead>
              <tbody>
                {partyWiseRows.map((r, idx) => (
                  <tr key={`${r.name}-${idx}`}>
                    <td>
                      <strong>{r.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.phone}</div>
                    </td>
                    <td>{r.bills}</td>
                    <td>{formatINR(r.sales)}</td>
                    <td>{formatINR(r.cost)}</td>
                    <td>
                      <span className={`status-pill ${r.profit >= 0 ? 'status-ok' : 'status-out'}`}>
                        {formatINR(r.profit)}
                      </span>
                    </td>
                    <td>
                      <strong style={{ color: r.due > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                        {formatINR(r.due)}
                      </strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subReport === 'cashflow' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          <div className="card-box">
            <h3 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>Cash Flow Summary</h3>
            <table className="specs-table" style={{ marginTop: 0 }}>
              <tbody>
                <tr>
                  <td>Opening Cash + Bank</td>
                  <td><strong>{formatINR(financials.openingCash + financials.openingBank)}</strong></td>
                </tr>
                <tr>
                  <td>Sales &amp; Udhaar Cash/UPI Collected (+)</td>
                  <td style={{ color: 'var(--green-dark)' }}><strong>+ {formatINR(financials.salesCashInflow)}</strong></td>
                </tr>
                <tr>
                  <td>Owner Cash Added (+)</td>
                  <td style={{ color: 'var(--green-dark)' }}><strong>+ {formatINR(financials.capitalIn)}</strong></td>
                </tr>
                <tr>
                  <td>Paid to Suppliers for Stock (-)</td>
                  <td style={{ color: 'var(--danger)' }}><strong>- {formatINR(financials.purchaseCashOutflow)}</strong></td>
                </tr>
                <tr>
                  <td>Sales Return Cash/UPI Refunds (-)</td>
                  <td style={{ color: 'var(--danger)' }}><strong>- {formatINR(financials.returnCashOutflow)}</strong></td>
                </tr>
                <tr>
                  <td>Shop Expenses (-)</td>
                  <td style={{ color: 'var(--danger)' }}><strong>- {formatINR(financials.shopExpenses)}</strong></td>
                </tr>
                <tr>
                  <td>Owner Withdrawals (-)</td>
                  <td style={{ color: 'var(--danger)' }}><strong>- {formatINR(financials.ownerDrawings)}</strong></td>
                </tr>
                <tr>
                  <td><strong>Closing Cash In Hand</strong></td>
                  <td><strong>{formatINR(financials.cashInHand)}</strong></td>
                </tr>
                <tr>
                  <td><strong>Closing UPI / Bank Balance</strong></td>
                  <td><strong>{formatINR(financials.bankBalance)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card-box">
            <h3 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>1-Click Stock Valuation</h3>
            <table className="specs-table" style={{ marginTop: 0 }}>
              <tbody>
                <tr>
                  <td>Total Products in Catalog</td>
                  <td><strong>{products.length} items</strong></td>
                </tr>
                <tr>
                  <td>Total Units in Shop</td>
                  <td><strong>{products.reduce((s, p) => s + Math.max(0, Number(p.stock) || 0), 0)} units</strong></td>
                </tr>
                <tr>
                  <td>Stock Value at Purchase Cost</td>
                  <td><strong style={{ color: 'var(--green-dark)', fontSize: '1.1rem' }}>{formatINR(financials.stockAtCost)}</strong></td>
                </tr>
                <tr>
                  <td>Stock Value at Selling Price</td>
                  <td><strong>{formatINR(financials.stockAtSale)}</strong></td>
                </tr>
                <tr>
                  <td>Expected Profit Inside Current Stock</td>
                  <td><strong style={{ color: 'var(--green-dark)' }}>{formatINR(financials.stockAtSale - financials.stockAtCost)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}