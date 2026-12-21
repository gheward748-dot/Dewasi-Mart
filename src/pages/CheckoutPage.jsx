import React, { useEffect, useState } from 'react';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { formatINR, useStore } from '../context/StoreContext';

const JUST_ORDERED_KEY = 'dewasi_mart_just_ordered';

export default function CheckoutPage() {
  const {
    cartItemsDetailed,
    cartSubtotal,
    deliveryFee,
    cartTotal,
    customerProfile,
    customerUser,
    loginWithGoogle,
    placeOrder,
    lastOrder,
    clearLastOrder,
    navigate,
  } = useStore();

  const [form, setForm] = useState({
    name: customerProfile.name || '',
    phone: customerProfile.phone || '',
    address: customerProfile.address || '',
    village: customerProfile.village || '',
    pincode: customerProfile.pincode || '',
  });

  useEffect(() => {
    setForm((prev) => ({
      name: prev.name || customerProfile.name || '',
      phone: prev.phone || customerProfile.phone || '',
      address: prev.address || customerProfile.address || '',
      village: prev.village || customerProfile.village || '',
      pincode: prev.pincode || customerProfile.pincode || '',
    }));
  }, [customerProfile]);

  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [orderCompleted, setOrderCompleted] = useState(false);

  const validate = () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Please enter customer full name.';
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!form.address.trim()) nextErrors.address = 'Please enter house/shop number or landmark.';
    if (!form.village.trim()) nextErrors.village = 'Please enter your village or town name.';
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      nextErrors.pincode = 'Enter a valid 6-digit PIN code.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildWhatsAppMessage = (order) => {
    const itemLines = order.items
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.name} (${i.unit}) x ${i.quantity} = ${formatINR(i.price * i.quantity)}`
      )
      .join('\n');

    return [
      `*NEW ORDER - DEWASI MART*`,
      `Order ID: ${order.id}`,
      `Customer: ${order.customer.name}`,
      `Phone: ${order.customer.phone}`,
      `Address: ${order.customer.address}`,
      `Village/Town: ${order.customer.village}`,
      `PIN Code: ${order.customer.pincode}`,
      ``,
      `*Items:*`,
      itemLines,
      ``,
      `Subtotal: ${formatINR(order.subtotal)}`,
      `Delivery: ${order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}`,
      `*Total Payable: ${formatINR(order.total)}*`,
      `Mode: ${order.paymentMethod}`,
    ].join('\n');
  };

  const getWhatsAppUrl = (order) => {
    const cleanDigits = STORE_CONTACT_PLACEHOLDERS.whatsappNumber.replace(/\D/g, '');
    const waNumber = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(buildWhatsAppMessage(order))}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const created = await placeOrder({
        customer: {
          name: form.name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          village: form.village.trim(),
          pincode: form.pincode.trim(),
        },
        paymentMethod,
      });
      sessionStorage.setItem(JUST_ORDERED_KEY, '1');
      setOrderCompleted(true);

      if (paymentMethod === 'WhatsApp Order') {
        window.open(getWhatsAppUrl(created), '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setSubmitError(err.message || 'Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const showConfirmation = Boolean(
    lastOrder &&
      (orderCompleted ||
        (cartItemsDetailed.length === 0 && sessionStorage.getItem(JUST_ORDERED_KEY) === '1'))
  );

  const handleDoneNavigating = (targetRoute) => {
    sessionStorage.removeItem(JUST_ORDERED_KEY);
    setOrderCompleted(false);
    clearLastOrder();
    navigate(targetRoute);
  };

  if (showConfirmation) {
    const whatsappSlip = buildWhatsAppMessage(lastOrder);
    const whatsappUrl = getWhatsAppUrl(lastOrder);

    return (
      <section className="section">
        <div className="container" style={{ maxWidth: '720px' }}>
          <div className="card-box">
            <div className="alert alert-success" style={{ marginBottom: '18px' }}>
              <strong>Order Recorded Successfully!</strong> Order ID: <strong>{lastOrder.id}</strong>
            </div>

            <h1 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>
              Thank you, {lastOrder.customer.name}
            </h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '18px' }}>
              Your order ({lastOrder.paymentMethod}) has been received for{' '}
              <strong>
                {lastOrder.customer.village} ({lastOrder.customer.pincode})
              </strong>
              .
            </p>

            {lastOrder.paymentMethod === 'WhatsApp Order' && (
              <div className="alert alert-info" style={{ marginBottom: '18px' }}>
                <strong>Send to Dewasi Mart WhatsApp (+91 {STORE_CONTACT_PLACEHOLDERS.phone}):</strong>
                <p style={{ marginTop: '6px', marginBottom: '12px' }}>
                  If WhatsApp did not open automatically, click the green button below to send your
                  order message directly to our phone:
                </p>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  style={{ marginBottom: '12px' }}
                >
                  Open WhatsApp &amp; Send Order
                </a>
                <pre
                  style={{
                    marginTop: '8px',
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: '0.82rem',
                    background: '#ffffff',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #fde68a',
                    color: 'var(--text)',
                  }}
                >
                  {whatsappSlip}
                </pre>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleDoneNavigating('home')}
              >
                Continue Shopping
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleDoneNavigating('account')}
              >
                View My Orders
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (cartItemsDetailed.length === 0) {
    return (
      <section className="section">
        <div className="container" style={{ maxWidth: '640px' }}>
          <div className="card-box" style={{ textAlign: 'center', padding: '42px 20px' }}>
            <h2 style={{ marginBottom: '8px' }}>Your cart is empty</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '18px' }}>
              Add products to your cart before proceeding to checkout.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('catalog', { category: 'All' })}
              >
                Browse Catalog
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('account')}
              >
                View Past Orders
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="container">
        <h1 className="section-title" style={{ marginBottom: '6px' }}>
          Checkout
        </h1>
        <p className="section-sub" style={{ marginBottom: '18px' }}>
          Choose Cash on Delivery or Order via WhatsApp.
        </p>

        {!customerUser && (
          <div
            className="alert alert-info"
            style={{
              marginBottom: '20px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <span>
              <strong>Save your order history:</strong> Sign in with Google or Mobile Number so you can track this order anytime.
            </span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => loginWithGoogle().catch(() => {})}
              >
                Sign in with Google
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('account')}
              >
                Mobile Login
              </button>
            </div>
          </div>
        )}

        {submitError && (
          <div className="alert alert-error" style={{ marginBottom: '18px' }}>
            {submitError}
          </div>
        )}

        <div className="checkout-grid">
          <form className="card-box" onSubmit={handleSubmit} noValidate>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '16px' }}>Delivery Details</h2>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="chk-name">Full Name *</label>
                <input
                  id="chk-name"
                  className="input-control"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g., Mahendra Dewasi"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>

              <div className="form-field">
                <label htmlFor="chk-phone">Mobile Number (10 digits) *</label>
                <input
                  id="chk-phone"
                  className="input-control"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>

              <div className="form-field full">
                <label htmlFor="chk-address">Street / House / Landmark Address *</label>
                <input
                  id="chk-address"
                  className="input-control"
                  type="text"
                  autoComplete="street-address"
                  placeholder="House no., Mohalla, Near School / Temple"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                {errors.address && <span className="field-error">{errors.address}</span>}
              </div>

              <div className="form-field">
                <label htmlFor="chk-village">Village / Town *</label>
                <input
                  id="chk-village"
                  className="input-control"
                  type="text"
                  autoComplete="address-level2"
                  placeholder="e.g., Jojawar, Marwar Junction, Pali"
                  value={form.village}
                  onChange={(e) => setForm({ ...form, village: e.target.value })}
                />
                {errors.village && <span className="field-error">{errors.village}</span>}
              </div>

              <div className="form-field">
                <label htmlFor="chk-pin">PIN Code *</label>
                <input
                  id="chk-pin"
                  className="input-control"
                  type="text"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  placeholder="e.g., 306022"
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                />
                {errors.pincode && <span className="field-error">{errors.pincode}</span>}
              </div>
            </div>

            <h2 style={{ fontSize: '1.15rem', margin: '24px 0 12px' }}>Order Option</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
              <label
                className={`payment-option ${
                  paymentMethod === 'Cash on Delivery' ? 'selected' : ''
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'Cash on Delivery'}
                  onChange={() => setPaymentMethod('Cash on Delivery')}
                />
                <div>
                  <strong>Cash on Delivery (COD)</strong>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Pay in cash when your hardware or home supplies arrive at your doorstep.
                  </p>
                </div>
              </label>

              <label
                className={`payment-option ${
                  paymentMethod === 'WhatsApp Order' ? 'selected' : ''
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'WhatsApp Order'}
                  onChange={() => setPaymentMethod('WhatsApp Order')}
                />
                <div>
                  <strong>Order via WhatsApp</strong>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Opens WhatsApp with your full order ready to send to +91{' '}
                    {STORE_CONTACT_PLACEHOLDERS.phone}.
                  </p>
                </div>
              </label>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={submitting}
            >
              {submitting
                ? 'Placing Order...'
                : paymentMethod === 'WhatsApp Order'
                ? `Order on WhatsApp (${formatINR(cartTotal)})`
                : `Confirm Cash on Delivery (${formatINR(cartTotal)})`}
            </button>
          </form>

          <aside className="card-box">
            <h2 style={{ fontSize: '1.1rem', marginBottom: '14px' }}>
              Order Summary ({cartItemsDetailed.length} items)
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              {cartItemsDetailed.map(({ product, quantity, lineTotal }) => (
                <div
                  key={product.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                    fontSize: '0.88rem',
                    paddingBottom: '8px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{product.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Qty: {quantity} &times; {formatINR(product.price)}
                    </div>
                  </div>
                  <strong style={{ flexShrink: 0 }}>{formatINR(lineTotal)}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Subtotal</span>
                <span>{formatINR(cartSubtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Delivery</span>
                <span>{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '1.1rem',
                  fontWeight: 800,
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <span>Total</span>
                <span>{formatINR(cartTotal)}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
