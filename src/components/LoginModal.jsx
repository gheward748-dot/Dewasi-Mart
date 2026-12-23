import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { CloseIcon } from './Icons';

export default function LoginModal({ onSkip }) {
  const { loginWithGoogle, loginWithPhone, registerWithPhone } = useStore();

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
      } else if (
        err.code === 'auth/popup-blocked' ||
        err.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setAuthError('Google popup is blocked here. Please sign in with your Mobile Number below.');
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
        setAuthError('This mobile number already has an account. Switch to Sign In.');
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to DEWASI MART"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.62)',
        backdropFilter: 'blur(3px)',
        zIndex: 75,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
    >
      <div
        className="card-box"
        style={{
          width: '100%',
          maxWidth: '440px',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
          padding: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img
              src="./icon-192.png"
              alt="DEWASI MART"
              width={40}
              height={40}
              style={{ borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }}
            />
            <div>
              <h2 style={{ fontSize: '1.18rem', lineHeight: 1.2 }}>Welcome to DEWASI MART</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Sign in to save your address &amp; track orders
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onSkip}
            aria-label="Close login popup"
            style={{ padding: '6px' }}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {authError && (
          <div className="alert alert-error" style={{ marginBottom: '12px' }}>
            {authError}
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={handleGoogleSignIn}
          disabled={busy}
          style={{ padding: '11px 14px', marginBottom: '14px', fontWeight: 700 }}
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
            gap: '10px',
            marginBottom: '14px',
            color: 'var(--text-light)',
            fontSize: '0.74rem',
          }}
        >
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
          <span>OR MOBILE NUMBER &amp; PASSWORD</span>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('login');
              setAuthError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('register');
              setAuthError('');
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handlePhoneSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {mode === 'register' && (
            <div className="form-field">
              <label htmlFor="modal-name">Full Name *</label>
              <input
                id="modal-name"
                className="input-control"
                type="text"
                autoComplete="name"
                placeholder="e.g., Mahendra Dewasi"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="modal-phone">10-Digit Mobile Number *</label>
            <input
              id="modal-phone"
              className="input-control"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              placeholder="10-digit mobile number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="modal-pass">Password (min 6 characters) *</label>
            <input
              id="modal-pass"
              className="input-control"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={busy}
            style={{ marginTop: '4px', padding: '11px' }}
          >
            {busy
              ? 'Please wait...'
              : mode === 'register'
              ? 'Create Account & Continue'
              : 'Sign In & Explore Shop'}
          </button>
        </form>

        <button
          type="button"
          className="btn btn-ghost btn-sm btn-full"
          onClick={onSkip}
          style={{ marginTop: '10px', fontSize: '0.82rem' }}
        >
          Skip for now &amp; Browse Shop &rarr;
        </button>
      </div>
    </div>
  );
}