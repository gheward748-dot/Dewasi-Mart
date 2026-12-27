import { jsPDF } from 'jspdf';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import {
  drawQrOnPdf,
  generateQrDataUrl,
  getOrderQrDetails,
  STORE_UPI_ID,
} from './upiQr';

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n) {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`;
}

export function numberToIndianWords(amount) {
  const num = Math.round(Number(amount) || 0);
  if (num <= 0) return 'Rupees Zero Only';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  const parts = [];
  if (crore) parts.push(`${twoDigitWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitWords(rest));

  return `Rupees ${parts.join(' ')} Only`;
}

function formatPdfRs(amount) {
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount) || 0));
  return `Rs. ${formatted}`;
}

export function buildInvoicePdfDoc(order) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 36;
  const contentW = pageW - margin * 2;
  let y = 40;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(21, 128, 61);
  doc.text('DEWASI MART', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(27, 32, 29);
  doc.text(
    order.paymentMethod === 'Payment Pending' ? 'ESTIMATE / BILL' : 'RETAIL BILL / INVOICE',
    pageW - margin,
    y,
    { align: 'right' }
  );

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 101, 95);
  const addrLines = doc.splitTextToSize(STORE_CONTACT_PLACEHOLDERS.address, 300);
  doc.text(addrLines, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 32, 29);
  doc.text(`Bill No: ${order.id}`, pageW - margin, y, { align: 'right' });
  doc.text(
    `Date: ${new Date(order.createdAt).toLocaleString('en-IN')}`,
    pageW - margin,
    y + 13,
    { align: 'right' }
  );

  y += addrLines.length * 11 + 4;
  doc.setTextColor(90, 101, 95);
  doc.text(
    `Phone / WhatsApp: +91 ${STORE_CONTACT_PLACEHOLDERS.phone}  |  Email: ${STORE_CONTACT_PLACEHOLDERS.email}`,
    margin,
    y
  );

  y += 12;
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(1.5);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  const custName = order.customer?.name || 'Walk-in Customer';
  const custPhone = order.customer?.phone || '-';
  const custAddrParts = [
    order.customer?.address,
    order.customer?.village,
    order.customer?.pincode ? `- ${order.customer.pincode}` : '',
  ].filter(Boolean);
  const custAddr = custAddrParts.join(', ') || 'Counter Purchase';
  const addrWrap = doc.splitTextToSize(`Address: ${custAddr}`, 300);
  const boxH = Math.max(54, 34 + addrWrap.length * 12);

  doc.setFillColor(248, 250, 249);
  doc.setDrawColor(226, 232, 228);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, y, contentW, boxH, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(27, 32, 29);
  doc.text(`Customer: ${custName}`, margin + 10, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Phone: ${custPhone}`, margin + 10, y + 30);
  doc.text(addrWrap, margin + 10, y + 43);

  doc.text(`Payment: ${order.paymentMethod || 'Pending'}`, pageW - margin - 10, y + 16, {
    align: 'right',
  });
  doc.text(`Status: ${order.status || 'Confirmed'}`, pageW - margin - 10, y + 30, {
    align: 'right',
  });

  y += boxH + 16;

  const colX = {
    idx: margin + 8,
    item: margin + 32,
    qty: pageW - margin - 195,
    rate: pageW - margin - 125,
    amt: pageW - margin - 10,
  };

  const drawTableHeader = (topY) => {
    doc.setFillColor(241, 245, 242);
    doc.setDrawColor(209, 217, 212);
    doc.rect(margin, topY, contentW, 24, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 32, 29);
    doc.text('#', colX.idx, topY + 15);
    doc.text('Item Description', colX.item, topY + 15);
    doc.text('Qty', colX.qty, topY + 15, { align: 'right' });
    doc.text('Rate', colX.rate, topY + 15, { align: 'right' });
    doc.text('Amount', colX.amt, topY + 15, { align: 'right' });
    return topY + 24;
  };

  y = drawTableHeader(y);

  (order.items || []).forEach((item, idx) => {
    const nameLines = doc.splitTextToSize(item.name || 'Item', 245);
    const unitLine = item.unit ? `(${item.unit})` : '';
    const rowH = Math.max(26, nameLines.length * 12 + (unitLine ? 14 : 6));

    if (y + rowH > 740) {
      doc.addPage();
      y = 40;
      y = drawTableHeader(y);
    }

    doc.setDrawColor(226, 232, 228);
    doc.line(margin, y + rowH, pageW - margin, y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 32, 29);
    doc.text(String(idx + 1), colX.idx, y + 15);

    doc.setFont('helvetica', 'bold');
    doc.text(nameLines, colX.item, y + 14);
    if (unitLine) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(90, 101, 95);
      doc.text(unitLine, colX.item, y + 14 + nameLines.length * 11);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 32, 29);
    doc.text(String(item.quantity), colX.qty, y + 15, { align: 'right' });
    doc.text(formatPdfRs(item.price), colX.rate, y + 15, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatPdfRs(item.price * item.quantity), colX.amt, y + 15, { align: 'right' });

    y += rowH;
  });

  if (y > 565) {
    doc.addPage();
    y = 44;
  }

  y += 14;

  const discount = Number(order.discount) || 0;
  const deliveryFee = Number(order.deliveryFee) || 0;
  const subtotal = Number(order.subtotal) || 0;
  const total = Number(order.total) || 0;
  const returnCredit = Number(order.returnCreditApplied) || 0;
  const hasPaidField =
    order.paidAmount !== undefined && order.paidAmount !== null && order.paidAmount !== '';
  const paidAmount = hasPaidField ? Number(order.paidAmount) : null;
  const balanceDue =
    paidAmount !== null ? Math.max(0, total - paidAmount - returnCredit) : null;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(90, 101, 95);
  doc.text('Amount in Words:', margin, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(27, 32, 29);
  const wordsWrap = doc.splitTextToSize(numberToIndianWords(total), 265);
  doc.text(wordsWrap, margin, y + 18);

  let leftCursorY = y + 20 + wordsWrap.length * 11;
  if (order.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(90, 101, 95);
    doc.text('Notes:', margin, leftCursorY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(27, 32, 29);
    const noteWrap = doc.splitTextToSize(order.notes, 265);
    doc.text(noteWrap, margin, leftCursorY + 12);
    leftCursorY += 16 + noteWrap.length * 11;
  }

  const orderForQr = {
    ...order,
    paidAmount: paidAmount !== null ? paidAmount + returnCredit : order.paidAmount,
  };
  const qrDetails = getOrderQrDetails(orderForQr);
  const qrCardY = leftCursorY + 6;
  const qrCardH = 92;
  doc.setFillColor(248, 250, 249);
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, qrCardY, 265, qrCardH, 5, 5, 'FD');

  drawQrOnPdf(doc, qrDetails.upiUrl, margin + 10, qrCardY + 9, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(21, 128, 61);
  doc.text('SCAN & PAY VIA UPI', margin + 96, qrCardY + 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(27, 32, 29);
  doc.text(qrDetails.label, margin + 96, qrCardY + 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(90, 101, 95);
  doc.text(`UPI ID: ${qrDetails.upiId}`, margin + 96, qrCardY + 56);
  doc.text('PhonePe | GPay | Paytm | BHIM', margin + 96, qrCardY + 70);

  let ty = y + 6;
  const labelX = pageW - margin - 115;
  const valX = pageW - margin;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(90, 101, 95);
  doc.text('Subtotal:', labelX, ty, { align: 'right' });
  doc.setTextColor(27, 32, 29);
  doc.text(formatPdfRs(subtotal), valX, ty, { align: 'right' });

  if (discount > 0) {
    ty += 15;
    doc.setTextColor(21, 128, 61);
    doc.text('Discount:', labelX, ty, { align: 'right' });
    doc.text(`- ${formatPdfRs(discount)}`, valX, ty, { align: 'right' });
  }

  ty += 15;
  doc.setTextColor(90, 101, 95);
  doc.text('Delivery / Transport:', labelX, ty, { align: 'right' });
  doc.setTextColor(27, 32, 29);
  doc.text(deliveryFee === 0 ? 'FREE' : formatPdfRs(deliveryFee), valX, ty, { align: 'right' });

  ty += 10;
  doc.setDrawColor(21, 128, 61);
  doc.line(pageW - margin - 205, ty, pageW - margin, ty);
  ty += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(21, 128, 61);
  doc.text('Total Payable:', labelX, ty, { align: 'right' });
  doc.text(formatPdfRs(total), valX, ty, { align: 'right' });

  if (returnCredit > 0) {
    ty += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(21, 128, 61);
    doc.text('Return Credit:', labelX, ty, { align: 'right' });
    doc.text(`- ${formatPdfRs(returnCredit)}`, valX, ty, { align: 'right' });
  }

  if (paidAmount !== null) {
    ty += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(27, 32, 29);
    doc.text('Amount Paid:', labelX, ty, { align: 'right' });
    doc.text(formatPdfRs(paidAmount), valX, ty, { align: 'right' });

    const cashAmt = Number(order.cashPaid || 0);
    const upiAmt = Number(order.upiPaid || 0);
    if (cashAmt > 0 && upiAmt > 0) {
      ty += 13;
      doc.setFontSize(8.3);
      doc.setTextColor(90, 101, 95);
      doc.text(
        `(Cash: ${formatPdfRs(cashAmt)} + UPI: ${formatPdfRs(upiAmt)})`,
        valX,
        ty,
        { align: 'right' }
      );
      doc.setFontSize(9.8);
    }

    ty += 15;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(balanceDue > 0 ? 185 : 21, balanceDue > 0 ? 28 : 128, balanceDue > 0 ? 28 : 61);
    doc.text('Balance Due:', labelX, ty, { align: 'right' });
    doc.text(formatPdfRs(balanceDue), valX, ty, { align: 'right' });
  } else {
    ty += 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(180, 83, 9);
    doc.text('Payment: Awaiting Payment', valX, ty, { align: 'right' });
  }

  const footerY = Math.max(ty + 48, qrCardY + qrCardH + 34, 775);
  doc.setDrawColor(226, 232, 228);
  doc.line(margin, footerY - 24, pageW - margin, footerY - 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(90, 101, 95);
  doc.text('Thank you for shopping at DEWASI MART, Jojawar!', margin, footerY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(27, 32, 29);
  doc.text('For DEWASI MART (Authorised Signatory)', pageW - margin, footerY, {
    align: 'right',
  });

  return doc;
}

export function downloadBillPdf(order) {
  const doc = buildInvoicePdfDoc(order);
  doc.save(`Dewasi-Mart-Bill-${order.id}.pdf`);
}

export async function shareBillPdf(order, onNotify) {
  const doc = buildInvoicePdfDoc(order);
  const fileName = `Dewasi-Mart-Bill-${order.id}.pdf`;
  const pdfBlob = doc.output('blob');
  const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

  const cleanPhone = String(order.customer?.phone || '').replace(/\D/g, '');
  const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: `DEWASI MART Bill ${order.id}`,
        text: `Namaste ${order.customer?.name || ''}, please find your bill ${order.id} (${formatPdfRs(order.total)}) from DEWASI MART, Jojawar.`,
        files: [pdfFile],
      });
      if (onNotify) onNotify('PDF bill shared!');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }

  doc.save(fileName);

  const itemLines = (order.items || [])
    .map(
      (i, idx) =>
        `${idx + 1}. ${i.name} (${i.unit || ''}) x ${i.quantity} = ${formatPdfRs(
          i.price * i.quantity
        )}`
    )
    .join('\n');

  const returnCredit = Number(order.returnCreditApplied) || 0;
  const hasPaidField =
    order.paidAmount !== undefined && order.paidAmount !== null && order.paidAmount !== '';
  const msg = [
    `*DEWASI MART - BILL RECEIPT*`,
    `Bill No: *${order.id}*`,
    `Customer: ${order.customer?.name || 'Customer'}`,
    ``,
    itemLines,
    ``,
    order.discount > 0 ? `Discount: - ${formatPdfRs(order.discount)}` : null,
    `*Total Payable: ${formatPdfRs(order.total)}*`,
    returnCredit > 0 ? `Return Credit: - ${formatPdfRs(returnCredit)}` : null,
    hasPaidField
      ? `Paid: ${formatPdfRs(order.paidAmount)} | Balance Due: ${formatPdfRs(
          Math.max(0, Number(order.total) - Number(order.paidAmount) - returnCredit)
        )}`
      : `Payment: Pending`,
    `Pay via UPI ID: ${STORE_UPI_ID}`,
    ``,
    `Thank you! - DEWASI MART, Jojawar (+91 ${STORE_CONTACT_PLACEHOLDERS.phone})`,
  ]
    .filter(Boolean)
    .join('\n');

  if (waPhone.length >= 10) {
    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
    if (onNotify) {
      onNotify('PDF downloaded & WhatsApp opened! Drag the PDF from Downloads into the chat (or use Copy Bill Img + Ctrl+V).');
    }
  } else if (onNotify) {
    onNotify('PDF bill downloaded! Enter a valid 10-digit customer phone to open WhatsApp.');
  }
}

export async function copyBillImageAndOpenWhatsApp(order, onNotify) {
  const items = order.items || [];
  const returnCredit = Number(order.returnCreditApplied) || 0;
  const hasPaidField =
    order.paidAmount !== undefined && order.paidAmount !== null && order.paidAmount !== '';
  const balanceDue = hasPaidField
    ? Math.max(0, Number(order.total) - Number(order.paidAmount) - returnCredit)
    : null;

  const qrDetails = getOrderQrDetails({
    ...order,
    paidAmount: hasPaidField ? Number(order.paidAmount) + returnCredit : order.paidAmount,
  });

  const qrDataUrl = await generateQrDataUrl(qrDetails.upiUrl, 160);
  const qrImg = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  const width = 700;
  const rowH = 38;
  const visibleItems = items.slice(0, 14);
  const extraItemsCount = Math.max(0, items.length - visibleItems.length);
  const height = 430 + visibleItems.length * rowH + (extraItemsCount > 0 ? 28 : 0);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Header bar
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, width, 96);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DEWASI MART', 28, 44);

  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#dcfce7';
  ctx.fillText(`Jojawar, Pali (Raj.) • +91 ${STORE_CONTACT_PLACEHOLDERS.phone}`, 28, 72);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(order.id, width - 28, 42);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = '#dcfce7';
  ctx.fillText(new Date(order.createdAt).toLocaleDateString('en-IN'), width - 28, 66);

  // Customer info box
  ctx.fillStyle = '#f8faf9';
  ctx.fillRect(28, 114, width - 56, 62);
  ctx.strokeStyle = '#e2e8e4';
  ctx.strokeRect(28, 114, width - 56, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1b201d';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(`Customer: ${order.customer?.name || 'Customer'}`, 42, 140);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = '#5a655f';
  ctx.fillText(
    `Phone: ${order.customer?.phone || '-'}  •  ${order.customer?.village || 'Jojawar'}`,
    42,
    162
  );

  // Table header
  let y = 194;
  ctx.fillStyle = '#f1f5f2';
  ctx.fillRect(28, y, width - 56, 34);
  ctx.fillStyle = '#1b201d';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Item Description', 40, y + 22);
  ctx.textAlign = 'right';
  ctx.fillText('Qty', 450, y + 22);
  ctx.fillText('Rate', 545, y + 22);
  ctx.fillText('Amount', width - 40, y + 22);
  y += 34;

  visibleItems.forEach((item) => {
    ctx.strokeStyle = '#e2e8e4';
    ctx.beginPath();
    ctx.moveTo(28, y + rowH);
    ctx.lineTo(width - 28, y + rowH);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1b201d';
    ctx.font = 'bold 13px Arial, sans-serif';
    const label = `${item.name}${item.unit ? ` (${item.unit})` : ''}`.slice(0, 44);
    ctx.fillText(label, 40, y + 24);

    ctx.textAlign = 'right';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText(String(item.quantity), 450, y + 24);
    ctx.fillText(formatPdfRs(item.price), 545, y + 24);
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(formatPdfRs(item.price * item.quantity), width - 40, y + 24);
    y += rowH;
  });

  if (extraItemsCount > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5a655f';
    ctx.font = 'italic 13px Arial, sans-serif';
    ctx.fillText(`...and ${extraItemsCount} more item(s) (see PDF for full list)`, 40, y + 20);
    y += 28;
  }

  // Bottom QR + Totals
  const botY = y + 20;
  ctx.drawImage(qrImg, 32, botY, 132, 132);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#15803d';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('SCAN & PAY VIA UPI', 176, botY + 30);
  ctx.fillStyle = '#1b201d';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(qrDetails.label, 176, botY + 54);
  ctx.fillStyle = '#5a655f';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText(`UPI: ${qrDetails.upiId}`, 176, botY + 78);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#1b201d';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText(`Total: ${formatPdfRs(order.total)}`, width - 32, botY + 34);

  if (hasPaidField) {
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = '#5a655f';
    ctx.fillText(`Paid: ${formatPdfRs(order.paidAmount)}`, width - 32, botY + 62);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = balanceDue > 0 ? '#b91c1c' : '#15803d';
    ctx.fillText(`Balance Due: ${formatPdfRs(balanceDue)}`, width - 32, botY + 92);
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;

  let copied = false;
  if (navigator.clipboard && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Dewasi-Mart-Bill-${order.id}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const cleanPhone = String(order.customer?.phone || '').replace(/\D/g, '');
  const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const caption = `Namaste ${order.customer?.name || ''}, bill ${order.id} from DEWASI MART (Total: ${formatPdfRs(order.total)}${
    balanceDue !== null && balanceDue > 0 ? `, Balance Due: ${formatPdfRs(balanceDue)}` : ''
  }).`;

  if (waPhone.length >= 10) {
    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(caption)}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  if (onNotify) {
    onNotify(
      copied
        ? 'Bill Image COPIED! In WhatsApp chat, press Ctrl+V and hit Enter!'
        : 'Bill Image downloaded! Attach it in WhatsApp.'
    );
  }
}

export function buildLedgerPdfDoc(account) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 36;
  const contentW = pageW - margin * 2;
  let y = 40;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(21, 128, 61);
  doc.text('DEWASI MART - PARTY STATEMENT / LEDGER', margin, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 101, 95);
  doc.text(
    `${STORE_CONTACT_PLACEHOLDERS.address} | Phone: +91 ${STORE_CONTACT_PLACEHOLDERS.phone}`,
    margin,
    y
  );

  y += 12;
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(1.2);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  doc.setFillColor(248, 250, 249);
  doc.setDrawColor(226, 232, 228);
  doc.roundedRect(margin, y, contentW, 56, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(27, 32, 29);
  doc.text(`Party: ${account.name}`, margin + 10, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Phone: ${account.phone}  |  Village: ${account.village || '-'}`,
    margin + 10,
    y + 34
  );
  doc.text(`Statement Date: ${new Date().toLocaleDateString('en-IN')}`, margin + 10, y + 47);

  doc.text(`Total Billed: ${formatPdfRs(account.totalBilled)}`, pageW - margin - 10, y + 18, {
    align: 'right',
  });
  doc.text(
    `Paid + Returns: ${formatPdfRs(account.totalPaid + (account.totalReturned || 0))}`,
    pageW - margin - 10,
    y + 33,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(
    account.totalDue > 0 ? 185 : 21,
    account.totalDue > 0 ? 28 : 128,
    account.totalDue > 0 ? 28 : 61
  );
  doc.text(`Closing Balance Due: ${formatPdfRs(account.totalDue)}`, pageW - margin - 10, y + 48, {
    align: 'right',
  });

  y += 72;

  const col = {
    date: margin + 6,
    ref: margin + 70,
    part: margin + 150,
    dr: pageW - margin - 145,
    cr: pageW - margin - 80,
    bal: pageW - margin - 8,
  };

  const drawHead = (topY) => {
    doc.setFillColor(241, 245, 242);
    doc.setDrawColor(209, 217, 212);
    doc.rect(margin, topY, contentW, 22, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(27, 32, 29);
    doc.text('Date', col.date, topY + 14);
    doc.text('Ref No.', col.ref, topY + 14);
    doc.text('Particulars', col.part, topY + 14);
    doc.text('Debit', col.dr, topY + 14, { align: 'right' });
    doc.text('Credit', col.cr, topY + 14, { align: 'right' });
    doc.text('Balance', col.bal, topY + 14, { align: 'right' });
    return topY + 22;
  };

  y = drawHead(y);

  (account.ledgerEntries || []).forEach((row) => {
    const partLines = doc.splitTextToSize(row.particulars || '', 155);
    const rowH = Math.max(22, partLines.length * 11 + 8);
    if (y + rowH > 770) {
      doc.addPage();
      y = 40;
      y = drawHead(y);
    }

    doc.setDrawColor(226, 232, 228);
    doc.line(margin, y + rowH, pageW - margin, y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(27, 32, 29);
    doc.text(new Date(row.date).toLocaleDateString('en-IN'), col.date, y + 14);
    doc.text(String(row.ref || ''), col.ref, y + 14);
    doc.text(partLines, col.part, y + 13);

    doc.text(row.debit > 0 ? formatPdfRs(row.debit) : '-', col.dr, y + 14, { align: 'right' });
    doc.text(row.credit > 0 ? formatPdfRs(row.credit) : '-', col.cr, y + 14, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`${formatPdfRs(row.runningBalance)} ${row.runningBalance > 0 ? 'Dr' : ''}`, col.bal, y + 14, {
      align: 'right',
    });

    y += rowH;
  });

  return doc;
}

export function downloadLedgerPdf(account) {
  const doc = buildLedgerPdfDoc(account);
  const safeName = (account.name || 'Customer').replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Dewasi-Mart-Ledger-${safeName}.pdf`);
}

export async function shareLedgerPdf(account, reminderText, onNotify) {
  const doc = buildLedgerPdfDoc(account);
  const safeName = (account.name || 'Customer').replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `Dewasi-Mart-Ledger-${safeName}.pdf`;
  const pdfBlob = doc.output('blob');
  const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

  if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: `DEWASI MART Statement - ${account.name}`,
        text: reminderText,
        files: [pdfFile],
      });
      if (onNotify) onNotify('Ledger PDF shared!');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }

  doc.save(fileName);
  const cleanPhone = String(account.phone || '').replace(/\D/g, '');
  const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  if (waPhone.length >= 10) {
    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(reminderText)}`,
      '_blank',
      'noopener,noreferrer'
    );
    if (onNotify) {
      onNotify('Ledger PDF downloaded & WhatsApp opened! Drag the PDF from Downloads into the chat.');
    }
  } else if (onNotify) {
    onNotify('Ledger PDF downloaded!');
  }
}
