import QRCode from 'qrcode';

export const STORE_UPI_ID = '8875616577@okbizaxis';
export const STORE_UPI_NAME = 'DEWASI MART';

export function buildUpiLink({
  upiId = STORE_UPI_ID,
  name = STORE_UPI_NAME,
  amount = 0,
  note = '',
} = {}) {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: name.trim(),
    cu: 'INR',
  });

  const numAmt = Number(amount);
  if (!Number.isNaN(numAmt) && numAmt > 0) {
    params.set('am', numAmt.toFixed(2));
  }

  const cleanNote = String(note || '')
    .replace(/[^a-zA-Z0-9\s\-]/g, '')
    .trim()
    .slice(0, 40);
  if (cleanNote) {
    params.set('tn', cleanNote);
  }

  return `upi://pay?${params.toString()}`;
}

export function getOrderQrDetails(order) {
  const total = Number(order?.total) || 0;
  const hasPaidField =
    order?.paidAmount !== undefined && order?.paidAmount !== null && order?.paidAmount !== '';
  const paid = hasPaidField ? Math.max(0, Number(order.paidAmount) || 0) : null;
  const balanceDue = paid !== null ? Math.max(0, total - paid) : null;

  let amountToPay = total;
  let label = `Scan & Pay: Rs. ${new Intl.NumberFormat('en-IN').format(total)}`;

  if (balanceDue !== null) {
    if (balanceDue > 0) {
      amountToPay = balanceDue;
      label = `Scan & Pay Due: Rs. ${new Intl.NumberFormat('en-IN').format(balanceDue)}`;
    } else {
      amountToPay = 0;
      label = 'PAID IN FULL | Store UPI';
    }
  }

  return {
    upiId: STORE_UPI_ID,
    amountToPay,
    label,
    upiUrl: buildUpiLink({
      upiId: STORE_UPI_ID,
      name: STORE_UPI_NAME,
      amount: amountToPay,
      note: `Bill ${order?.id || ''}`,
    }),
  };
}

export async function generateQrDataUrl(text, width = 240) {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1b201d',
      light: '#ffffff',
    },
  });
}

export function drawQrOnPdf(doc, text, x, y, boxSize) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const cell = boxSize / count;

  doc.setFillColor(255, 255, 255);
  doc.rect(x - 3, y - 3, boxSize + 6, boxSize + 6, 'F');

  doc.setFillColor(27, 32, 29);
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        doc.rect(x + c * cell, y + r * cell, cell + 0.15, cell + 0.15, 'F');
      }
    }
  }
}