import React, { useEffect, useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import {
  buildUpiLink,
  generateQrDataUrl,
  STORE_UPI_ID,
  STORE_UPI_NAME,
} from '../services/upiQr';
import { CloseIcon } from './Icons';

export default function QrGeneratorModal({
  initialAmount = '',
  initialNote = '',
  onClose,
  showToast,
}) {
  const [upiId, setUpiId] = useState(STORE_UPI_ID);
  const [payeeName, setPayeeName] = useState(STORE_UPI_NAME);
  const [mode, setMode] = useState('fixed'); // 'fixed' | 'open'
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [note, setNote] = useState(initialNote || '');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const numericAmt = mode === 'fixed' ? Math.max(0, Number(amount) || 0) : 0;

  const upiUrl = useMemo(
    () =>
      buildUpiLink({
        upiId: upiId || STORE_UPI_ID,
        name: payeeName || STORE_UPI_NAME,
        amount: numericAmt,
        note,
      }),
    [upiId, payeeName, numericAmt, note]
  );

  useEffect(() => {
    let active = true;
    generateQrDataUrl(upiUrl, 280)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('QR error:', err));
    return () => {
      active = false;
    };
  }, [upiUrl]);

  const buildPosterCanvas = () =>
    new Promise((resolve, reject) => {
      if (!qrDataUrl) return reject(new Error('QR not ready yet.'));
      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 760;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 600, 760);

      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, 600, 128);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(payeeName || 'DEWASI MART', 300, 62);

      ctx.fillStyle = '#bbf7d0';
      ctx.font = '18px Arial, sans-serif';
      ctx.fillText('Jojawar, Pali, Rajasthan - 306022', 300, 96);

      if (numericAmt > 0) {
        ctx.fillStyle = '#ecfdf3';
        ctx.fillRect(90, 152, 420, 52);
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2;
        ctx.strokeRect(90, 152, 420, 52);
        ctx.fillStyle = '#166534';
        ctx.font = 'bold 26px Arial, sans-serif';
        ctx.fillText(
          `Fixed Amount: Rs. ${new Intl.NumberFormat('en-IN').format(numericAmt)}`,
          300,
          187
        );
      } else {
        ctx.fillStyle = '#1b201d';
        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.fillText('SCAN & PAY VIA ANY UPI APP', 300, 185);
      }

      const qrImg = new Image();
      qrImg.onload = () => {
        ctx.drawImage(qrImg, 130, 224, 340, 340);

        ctx.fillStyle = '#1b201d';
        ctx.font = 'bold 22px Arial, sans-serif';
        ctx.fillText(`UPI ID: ${upiId}`, 300, 610);

        if (note.trim()) {
          ctx.fillStyle = '#5a655f';
          ctx.font = '18px Arial, sans-serif';
          ctx.fillText(`Note: ${note.trim()}`, 300, 644);
        }

        ctx.fillStyle = '#5a655f';
        ctx.font = '18px Arial, sans-serif';
        ctx.fillText('Google Pay  |  PhonePe  |  Paytm  |  BHIM', 300, 695);

        ctx.fillStyle = '#15803d';
        ctx.fillRect(0, 742, 600, 18);

        resolve(canvas);
      };
      qrImg.onerror = reject;
      qrImg.src = qrDataUrl;
    });

  const handleDownloadPoster = async () => {
    try {
      const canvas = await buildPosterCanvas();
      const a = document.createElement('a');
      a.download =
        numericAmt > 0
          ? `Dewasi-Mart-UPI-Rs-${numericAmt}.png`
          : 'Dewasi-Mart-Counter-UPI-QR.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
      showToast('QR Poster PNG downloaded!');
    } catch (err) {
      showToast(err.message || 'Could not download QR.');
    }
  };

  const handleSharePoster = async () => {
    try {
      const canvas = await buildPosterCanvas();
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const fileName =
          numericAmt > 0
            ? `Dewasi-Mart-Pay-Rs-${numericAmt}.png`
            : 'Dewasi-Mart-UPI-QR.png';
        const file = new File([blob], fileName, { type: 'image/png' });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: 'DEWASI MART UPI Payment QR',
              text:
                numericAmt > 0
                  ? `Scan & pay ${formatINR(numericAmt)} to DEWASI MART (${upiId}).`
                  : `Scan & pay DEWASI MART (${upiId}).`,
              files: [file],
            });
            return;
          } catch (err) {
            if (err.name === 'AbortError') return;
          }
        }

        const a = document.createElement('a');
        a.download = fileName;
        a.href = canvas.toDataURL('image/png');
        a.click();
        showToast('QR Poster downloaded! Share it on WhatsApp from Downloads.');
      }, 'image/png');
    } catch (err) {
      showToast(err.message || 'Could not share QR.');
    }
  };

  const handlePrintQr = async () => {
    try {
      const canvas = await buildPosterCanvas();
      const imgUrl = canvas.toDataURL('image/png');
      const win = window.open('', '_blank', 'width=520,height=700');
      if (!win) {
        showToast('Allow popups to print QR standee.');
        return;
      }
      win.document.write(`
        <!DOCTYPE html>
        <html>
        <head><title>DEWASI MART UPI QR</title></head>
        <body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#f8faf9;">
          <div style="text-align:center;">
            <img src="${imgUrl}" style="max-width:380px;border:1px solid #cbd5cf;border-radius:12px;" /><br/>
            <button onclick="window.print()" style="margin-top:14px;padding:10px 22px;background:#15803d;color:#fff;border:none;border-radius:6px;font-weight:bold;cursor:pointer;">Print QR Standee</button>
          </div>
        </body>
        </html>
      `);
      win.document.close();
    } catch (err) {
      showToast(err.message || 'Could not prepare print view.');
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
          maxWidth: '640px',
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
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>DEWASI MART &mdash; UPI QR Generator</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Generate fixed-amount payment QR codes or a shop counter QR standee
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '18px',
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={`btn btn-sm ${mode === 'fixed' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('fixed')}
              >
                Fixed Amount QR
              </button>
              <button
                type="button"
                className={`btn btn-sm ${mode === 'open' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('open')}
              >
                Open Counter QR
              </button>
            </div>

            {mode === 'fixed' && (
              <div className="form-field">
                <label>Fixed Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  className="input-control"
                  placeholder="e.g., 3500"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Pre-fills &amp; locks this exact ₹ in GPay, PhonePe &amp; Paytm.
                </span>
              </div>
            )}

            <div className="form-field">
              <label>UPI ID</label>
              <input
                className="input-control"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>Shop / Payee Name</label>
              <input
                className="input-control"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>Note / Bill Reference (optional)</label>
              <input
                className="input-control"
                placeholder="e.g., Paint Bill or Udhaar"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="alert alert-info" style={{ fontSize: '0.78rem' }}>
              Always verify the received credit in Google Pay for Business / bank SMS before releasing goods. For bills above ₹2,000, ask customers to scan live with camera.
            </div>
          </div>

          <div
            style={{
              border: '1px solid var(--green-border)',
              background: 'var(--surface)',
              borderRadius: 'var(--radius-md)',
              padding: '18px',
              textAlign: 'center',
            }}
          >
            <strong style={{ color: 'var(--green-dark)', fontSize: '1.05rem' }}>
              {payeeName || 'DEWASI MART'}
            </strong>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, margin: '4px 0 10px' }}>
              {numericAmt > 0 ? `Fixed Payment: ${formatINR(numericAmt)}` : 'Scan & Pay Any Amount'}
            </div>

            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Dewasi Mart UPI QR Code"
                style={{
                  width: '210px',
                  height: '210px',
                  background: '#ffffff',
                  padding: '8px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  display: 'block',
                  margin: '0 auto 10px',
                }}
              />
            )}

            <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{upiId}</div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              PhonePe &bull; Google Pay &bull; Paytm &bull; BHIM
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm btn-full"
                onClick={handleSharePoster}
              >
                Share QR Poster
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-full"
                onClick={handleDownloadPoster}
              >
                Download QR Poster (PNG)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-full"
                onClick={handlePrintQr}
              >
                Print Counter Standee
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}