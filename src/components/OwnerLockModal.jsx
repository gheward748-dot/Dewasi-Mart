import React, { useState } from 'react';
import { CloseIcon } from './Icons';

export default function OwnerLockModal({
  ownerPasswordSet,
  actionLabel,
  onVerify,
  onClose,
}) {
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.trim().length < 4) {
      setError('Enter at least 4 characters.');
      return;
    }
    if (!ownerPasswordSet && password !== confirmPass) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await onVerify(password);
      onClose(true);
    } catch (err) {
      setError(err.message || 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.6)',
        zIndex: 95,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={() => onClose(false)}
    >
      <div
        className="card-box"
        style={{ width: '100%', maxWidth: '410px', boxShadow: 'var(--shadow-lg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
          }}
        >
          <h3 style={{ fontSize: '1.15rem' }}>
            {ownerPasswordSet ? 'Owner Password Required' : 'Set Owner Security Password'}
          </h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onClose(false)}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
          {ownerPasswordSet
            ? `Enter your Owner Password to unlock: ${actionLabel || 'Restricted Action'} (stays unlocked for 20 minutes).`
            : 'Create a private Owner Password / PIN to protect Profits, Balance Sheet, Sales Returns, and Deletes from counter staff.'}
        </p>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '12px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="form-field">
            <label>{ownerPasswordSet ? 'Owner Password / PIN' : 'Create Owner Password / PIN'}</label>
            <input
              type="password"
              className="input-control"
              placeholder="Min 4 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>

          {!ownerPasswordSet && (
            <div className="form-field">
              <label>Confirm Owner Password / PIN</label>
              <input
                type="password"
                className="input-control"
                placeholder="Re-enter password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
            <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
              {busy
                ? 'Verifying...'
                : ownerPasswordSet
                ? 'Unlock Owner Access'
                : 'Save Password & Unlock'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onClose(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}