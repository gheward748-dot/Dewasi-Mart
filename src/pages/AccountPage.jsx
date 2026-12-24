import React, { useState } from 'react';
import { authEmailToPhone, formatINR, useStore } from '../context/StoreContext';

export default function AccountPage() {
  const {
    orders,
    customerProfile,
    customerUser,
    authLoading,
    karigarMyPortal,
    karigarMyRegistration,
    loginWithGoogle,
    loginWithPhone,
    registerWithPhone,
    logoutCustomer,
    navigate,
  } = useStore();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      if (err.code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in popup was closed. Please try again.');
      } else {
        setAuthError(err.message || 'Could not sign in with Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (mode === 'register' && !name.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setAuthError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await registerWithPhone({ name, phone, password });
      } else {
        await loginWithPhone(phone, password);
      }
      setPassword('');
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
        setAuthError('This mobile number already has an account. Please switch to Sign In.');
      } else if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found'
      ) {
        setAuthError('Incorrect mobile number or password.');
      } else {
        setAuthError(err.message || 'Could not sign in. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const displayIdentity = customerUser
    ? authEmailToPhone(customerUser.email) || customerUser.email
    : '';

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: '900px' }}>
        <div className="section-header">
          <div>
            <h1 className="section-title">My Account &amp; Orders</h1>
            <p className="section-sub">
              Sign in with Google or your mobile number to save your address and track orders on any phone.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('catalog', { category: 'All' })}
          >
            Continue Shopping
          </button>
        </div>

        {/* Account Card */}
        {authLoading ? (
          <div className="card-box" style={{ marginBottom: '22px' }}>
            <p style={{ color: 'var(--text-muted)' }}>Checking your account...</p>
          </div>
        ) : customerUser ? (
          <div
            className="card-box"
            style={{
              marginBottom: '22px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '14px',
              background: 'var(--green-soft)',
              borderColor: 'var(--green-border)',
            }}
          >
            <div>
              <span className="status-pill status-ok" style={{ marginBottom: '6px' }}>
                Signed In
              </span>
              <h2 style={{ fontSize: '1.15rem' }}>
                {customerProfile.name || customerUser.displayName || 'Dewasi Mart Customer'}
              </h2>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Account: <strong>{displayIdentity}</strong> &bull; Orders synced with Firebase Cloud
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={logoutCustomer}
            >
              Sign Out
            </button>
          </div>
        ) : (
          <div className="card-box" style={{ marginBottom: '26px' }}>
            <h2 style={{ fontSize: '1.2rem', marginBottom: '6px' }}>
              Sign In to Save Your Orders &amp; Address
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Log in once so your past orders and delivery details stay safe even if you refresh or switch phones.
            </p>

            {authError && (
              <div className="alert alert-error" style={{ marginBottom: '14px' }}>
                {authError}
              </div>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={handleGoogleSignIn}
              disabled={busy}
              style={{ padding: '12px 16px', marginBottom: '16px', fontWeight: 700 }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.4 7.3 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.6 1.2 6.6l4 3.1c.9-2.9 3.6-4.9 6.8-4.9Z"
                />
              </svg>
              Continue with Google (Gmail)
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '16px',
                color: 'var(--text-light)',
                fontSize: '0.8rem',
              }}
            >
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
              <span>OR USE MOBILE NUMBER &amp; PASSWORD</span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
              <button
                type="button"
                className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setMode('login');
                  setAuthError('');
                }}
              >
                Existing Customer (Sign In)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setMode('register');
                  setAuthError('');
                }}
              >
                New Customer (Create Account)
              </button>
            </div>

            <form onSubmit={handlePhoneSubmit} className="form-grid">
              {mode === 'register' && (
                <div className="form-field full">
                  <label htmlFor="acc-name">Your Full Name *</label>
                  <input
                    id="acc-name"
                    className="input-control"
                    type="text"
                    placeholder="e.g., Mahendra Dewasi"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}

              <div className="form-field">
                <label htmlFor="acc-phone">10-Digit Mobile Number *</label>
                <input
                  id="acc-phone"
                  className="input-control"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="acc-pass">Password (min 6 characters) *</label>
                <input
                  id="acc-pass"
                  className="input-control"
                  type="password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="form-field full">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy
                    ? 'Please wait...'
                    : mode === 'register'
                    ? 'Create Account & Sign In'
                    : 'Sign In with Mobile Number'}
                </button>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Forgot your password? Message Dewasi Mart on WhatsApp (+91 8000953578) to check your order status.
                </p>
              </div>
            </form>
          </div>
        )}

        {/* Visible ONLY to Admin-approved / registered Karigars — hidden from normal customers */}
        {customerUser && (karigarMyPortal || karigarMyRegistration) && (
          <div
            className="card-box"
            style={{
              marginBottom: '22px',
              borderColor: 'var(--green)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div>
              <strong style={{ fontSize: '1.05rem', color: 'var(--green-dark)' }}>
                Karigar Partner Portal ({karigarMyPortal?.trade || karigarMyRegistration?.trade})
              </strong>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                {karigarMyPortal
                  ? `Unlocked Balance: ${karigarMyPortal.availablePoints || 0} pts (${formatINR(
                      karigarMyPortal.availableRupees || 0
                    )})`
                  : `Status: ${karigarMyRegistration?.status || 'Pending Admin Approval'}`}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate('karigar')}
            >
              Open Karigar Portal &rarr;
            </button>
          </div>
        )}

        {customerProfile.address && (
          <div className="card-box" style={{ marginBottom: '22px' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '6px' }}>Saved Delivery Address</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              <strong>{customerProfile.name}</strong>
              {customerProfile.phone ? ` • ${customerProfile.phone}` : ''}
              <br />
              {customerProfile.address}, {customerProfile.village} - {customerProfile.pincode}
            </p>
          </div>
        )}

        <h2 style={{ fontSize: '1.2rem', marginBottom: '12px' }}>
          {customerUser ? 'Your Cloud Order History' : 'Recent Orders on This Device'} ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <div className="card-box" style={{ textAlign: 'center', padding: '40px 20px' }}>
            <h3 style={{ marginBottom: '8px' }}>No orders placed yet</h3>
            <p style={{ color: 'var(--text-muted)' }}>
              Once you place a Cash on Delivery or WhatsApp order, it will appear here with live status updates.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {orders.map((order) => (
              <div key={order.id} className="card-box">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '10px',
                    paddingBottom: '12px',
                    borderBottom: '1px solid var(--border)',
                    marginBottom: '12px',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '1rem' }}>{order.id}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {new Date(order.createdAt).toLocaleString('en-IN')} &bull;{' '}
                      {order.paymentMethod}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="status-pill status-ok">{order.status}</span>
                    <div style={{ fontWeight: 800, marginTop: '4px' }}>
                      {formatINR(order.total)}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Deliver to: {order.customer.name}, {order.customer.address},{' '}
                  {order.customer.village} ({order.customer.pincode})
                </div>

                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.88rem' }}>
                  {order.items.map((item) => (
                    <li key={item.productId}>
                      {item.name} &times; {item.quantity} ({formatINR(item.price * item.quantity)})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}