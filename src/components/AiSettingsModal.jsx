import React, { useState } from 'react';
import { aiService } from '../services/aiService';
import { CloseIcon } from './Icons';

export default function AiSettingsModal({
  aiSettings = {},
  onSave,
  onClose,
  showToast,
}) {
  const [apiKey, setApiKey] = useState(aiSettings?.geminiApiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const handleTest = async () => {
    setError('');
    setStatusMsg('');
    if (!apiKey.trim()) {
      setError('Paste your Gemini API key first.');
      return;
    }
    setTesting(true);
    try {
      await aiService.testApiKey(apiKey.trim());
      setStatusMsg('Connection successful! Gemini AI is ready for Voice & Supplier Bill scanning.');
    } catch (err) {
      setError(err.message || 'Invalid API key or network error.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave({ geminiApiKey: apiKey.trim() });
      showToast('AI Settings saved privately to Admin Cloud!');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save AI settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 20, 0.58)',
        zIndex: 98,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
      onClick={onClose}
    >
      <div
        className="card-box"
        style={{ width: '100%', maxWidth: '500px', boxShadow: 'var(--shadow-lg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.18rem' }}>AI Assistant Setup (Gemini)</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Powers Voice Billing, Voice Product Adding &amp; Supplier Bill Scanner
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="alert alert-info" style={{ marginBottom: '14px', fontSize: '0.82rem' }}>
          <strong>How to get a free Gemini API Key (1 minute):</strong>
          <ol style={{ margin: '6px 0 0 18px', padding: 0 }}>
            <li>
              Visit{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--green-dark)', fontWeight: 700, textDecoration: 'underline' }}
              >
                aistudio.google.com/apikey
              </a>{' '}
              and sign in with Gmail.
            </li>
            <li>Click <strong>Create API Key</strong> and copy it.</li>
            <li>Paste it below — saved privately inside your Admin Firestore only.</li>
          </ol>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '12px' }}>
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="alert alert-success" style={{ marginBottom: '12px' }}>
            {statusMsg}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Gemini API Key</label>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.74rem', padding: '1px 6px' }}
                onClick={() => setShowKey((s) => !s)}
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              type={showKey ? 'text' : 'password'}
              className="input-control"
              placeholder="AIzaSy..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={testing}
              onClick={handleTest}
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save AI Key to Cloud'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}