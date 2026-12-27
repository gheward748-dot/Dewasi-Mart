import React, { useEffect, useMemo, useState } from 'react';
import { authEmailToPhone, formatINR, useStore } from '../context/StoreContext';

const DEFAULT_GIFT_TIERS = [
  { pts: 500, title: 'Bronze Partner', gift: 'Starter Gift Target' },
  { pts: 1500, title: 'Silver Partner', gift: 'Silver Gift Target' },
  { pts: 3000, title: 'Gold Partner', gift: 'Gold Festival Gift' },
  { pts: 5000, title: 'Diamond Partner', gift: 'Mega Annual Gift' },
  { pts: 10000, title: 'Platinum Star', gift: 'VIP Bumper Gift' },
];

export default function KarigarPortalPage() {
  const {
    customerUser,
    customerProfile,
    authLoading,
    loginWithGoogle,
    loginWithPhone,
    registerWithPhone,
    logoutCustomer,
    karigarMyRegistration,
    karigarMyPortal,
    karigarMyRequests,
    loadKarigarPortalData,
    submitKarigarRegistration,
    submitKarigarRedeemRequest,
    navigate,
    showToast,
  } = useStore();

  const [canInstall, setCanInstall] = useState(() => Boolean(window.__dmInstallPrompt));
  const [isInstalled, setIsInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches
  );

  // Auth form state
  const [authMode, setAuthMode] = useState('login');
  const [aName, setAName] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aPass, setAPass] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Karigar registration / bank form state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regTrade, setRegTrade] = useState('Painter');
  const [regUpi, setRegUpi] = useState('');
  const [regBankHolder, setRegBankHolder] = useState('');
  const [regBankAcc, setRegBankAcc] = useState('');
  const [regBankIfsc, setRegBankIfsc] = useState('');
  const [savingReg, setSavingReg] = useState(false);

  // Redeem request state
  const [reqRs, setReqRs] = useState('');
  const [reqPts, setReqPts] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Dewasi ID — Partner Loyalty';
    const manifestEl = document.getElementById('app-manifest');
    const appleEl = document.getElementById('apple-app-title');
    if (manifestEl) manifestEl.setAttribute('href', './karigar-manifest.webmanifest');
    if (appleEl) appleEl.setAttribute('content', 'Dewasi ID');

    const onReady = () => setCanInstall(true);
    const onInstalled = () => {
      setCanInstall(false);
      setIsInstalled(true);
      showToast('Dewasi ID app installed!');
    };
    window.addEventListener('dm-install-ready', onReady);
    window.addEventListener('dm-app-installed', onInstalled);

    return () => {
      document.title = prevTitle;
      if (manifestEl) manifestEl.setAttribute('href', './manifest.webmanifest');
      if (appleEl) appleEl.setAttribute('content', 'DEWASI MART');
      window.removeEventListener('dm-install-ready', onReady);
      window.removeEventListener('dm-app-installed', onInstalled);
    };
  }, [showToast]);

  const handleInstallDewasiId = async () => {
    const promptEvent = window.__dmInstallPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        window.__dmInstallPrompt = null;
        setCanInstall(false);
      }
    } else {
      showToast(
        'To download Dewasi ID: tap your browser menu (⋮ or Share) and select "Install app" or "Add to Home Screen".'
      );
    }
  };

  useEffect(() => {
    if (karigarMyRegistration) {
      setRegName(karigarMyRegistration.name || '');
      setRegPhone(karigarMyRegistration.phone || '');
      setRegTrade(karigarMyRegistration.trade || 'Painter');
      setRegUpi(karigarMyRegistration.upiId || '');
      setRegBankHolder(karigarMyRegistration.bankHolder || '');
      setRegBankAcc(karigarMyRegistration.bankAccount || '');
      setRegBankIfsc(karigarMyRegistration.bankIfsc || '');
    } else if (customerUser) {
      const phoneFromAuth = authEmailToPhone(customerUser.email || '');
      setRegName(customerProfile?.name || customerUser.displayName || '');
      setRegPhone(customerProfile?.phone || phoneFromAuth || '');
    }
  }, [karigarMyRegistration, customerUser, customerProfile]);

  const handleGoogle = async () => {
    setAuthErr('');
    setAuthBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthErr(err.message || 'Google sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePhoneAuth = async (e) => {
    e.preventDefault();
    setAuthErr('');
    if (authMode === 'register' && !aName.trim()) {
      setAuthErr('Enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(aPhone.trim())) {
      setAuthErr('Enter a valid 10-digit mobile number.');
      return;
    }
    if (aPass.length < 6) {
      setAuthErr('Password must be at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        await registerWithPhone({ name: aName, phone: aPhone, password: aPass });
      } else {
        await loginWithPhone(aPhone, aPass);
      }
      setAPass('');
    } catch (err) {
      setAuthErr(err.message || 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegistrationSubmit = async (e) => {
    e.preventDefault();
    if (!regName.trim() || !/^[6-9]\d{9}$/.test(regPhone.trim())) {
      showToast('Enter your name and valid 10-digit phone number.');
      return;
    }
    if (!regUpi.trim() && !regBankAcc.trim()) {
      showToast('Enter your UPI ID or Bank Account number for payouts.');
      return;
    }
    setSavingReg(true);
    try {
      await submitKarigarRegistration({
        name: regName.trim(),
        phone: regPhone.trim(),
        trade: regTrade,
        upiId: regUpi.trim(),
        bankHolder: regBankHolder.trim(),
        bankAccount: regBankAcc.trim(),
        bankIfsc: regBankIfsc.trim().toUpperCase(),
      });
    } finally {
      setSavingReg(false);
    }
  };

  const ptsPerRs = Math.max(0.01, Number(karigarMyPortal?.ptsPerRs || 1));
  const availablePts = Number(karigarMyPortal?.availablePoints || 0);
  const availableRs = Number(karigarMyPortal?.availableRupees || 0);
  const redeemedPts = Number(karigarMyPortal?.redeemedPoints || 0);
  const pendingPts = Number(karigarMyPortal?.pendingPoints || 0);
  const unlockedEarnedPts = Number(
    karigarMyPortal?.unlockedPoints ?? Math.max(0, availablePts + redeemedPts)
  );
  const totalEarnedPts = unlockedEarnedPts + pendingPts;
  const totalEarnedValueRs = Math.round(totalEarnedPts / ptsPerRs);

  const milestoneProgress = useMemo(() => {
    const tiers =
      Array.isArray(karigarMyPortal?.giftMilestones) &&
      karigarMyPortal.giftMilestones.length > 0
        ? karigarMyPortal.giftMilestones
        : DEFAULT_GIFT_TIERS;

    const achieved = tiers.filter((t) => unlockedEarnedPts >= t.pts);
    const currentTier = achieved.length > 0 ? achieved[achieved.length - 1] : null;
    const nextTier = tiers.find((t) => unlockedEarnedPts < t.pts) || null;
    const prevPts = currentTier ? currentTier.pts : 0;
    const pct = nextTier
      ? Math.min(100, Math.max(4, Math.round(((unlockedEarnedPts - prevPts) / Math.max(1, nextTier.pts - prevPts)) * 100)))
      : 100;

    return { tiers, achieved, currentTier, nextTier, pct };
  }, [karigarMyPortal?.giftMilestones, unlockedEarnedPts]);

  const handleReqRsChange = (val) => {
    setReqRs(val);
    if (val === '') {
      setReqPts('');
    } else {
      setReqPts(String(Math.round((Number(val) || 0) * ptsPerRs)));
    }
  };

  const handleReqPtsChange = (val) => {
    setReqPts(val);
    if (val === '') {
      setReqRs('');
    } else {
      setReqRs(String(Math.round((Number(val) || 0) / ptsPerRs)));
    }
  };

  const handleSubmitRedeemRequest = async (e) => {
    e.preventDefault();
    const pts = Math.round(Number(reqPts) || 0);
    const rs = Math.round(Number(reqRs) || 0);
    if (pts <= 0 || rs <= 0) {
      showToast('Enter the amount or points you want to redeem.');
      return;
    }
    if (pts > availablePts) {
      showToast(`You can request up to ${availablePts} points (${formatINR(availableRs)}).`);
      return;
    }
    if (!regUpi.trim() && !regBankAcc.trim()) {
      showToast('Add your UPI ID or Bank Account details first.');
      return;
    }

    setSubmittingReq(true);
    try {
      await submitKarigarRedeemRequest({
        pointsRequested: pts,
        amountRupees: rs,
        upiId: regUpi.trim(),
        bankHolder: regBankHolder.trim(),
        bankAccount: regBankAcc.trim(),
        bankIfsc: regBankIfsc.trim().toUpperCase(),
        note: reqNote.trim(),
      });
      setReqRs('');
      setReqPts('');
      setReqNote('');
    } finally {
      setSubmittingReq(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--surface)', paddingBottom: '48px' }}>
      <header
        style={{
          background: '#141816',
          color: '#ffffff',
          padding: '10px 14px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="./icon-192.png"
            alt="Dewasi ID"
            width={34}
            height={34}
            style={{ borderRadius: '8px' }}
          />
          <div>
            <strong style={{ fontSize: '1.05rem', color: '#86efac', display: 'block', lineHeight: 1.15 }}>
              Dewasi ID
            </strong>
            <span style={{ fontSize: '0.7rem', color: '#cbd5cf' }}>
              DEWASI MART &bull; Painters, Plumbers &amp; Masons
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {!isInstalled && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleInstallDewasiId}
              style={
                canInstall
                  ? { boxShadow: '0 0 0 2px #86efac' }
                  : undefined
              }
            >
              Download Dewasi ID
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('home')}
          >
            Shop
          </button>
          {customerUser && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={logoutCustomer}
            >
              Sign Out
            </button>
          )}
        </div>
      </header>

      <div className="container" style={{ maxWidth: '760px', paddingTop: '18px' }}>
        {!isInstalled && (
          <div
            className="alert alert-success"
            style={{
              marginBottom: '14px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span style={{ fontSize: '0.84rem' }}>
              <strong>Install Dewasi ID App</strong> on your phone to check loyalty points &amp; request bank payouts in 1 tap.
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleInstallDewasiId}>
              Download App
            </button>
          </div>
        )}

        {authLoading ? (
          <div className="card-box" style={{ textAlign: 'center', padding: '32px' }}>
            <p style={{ color: 'var(--text-muted)' }}>Loading your Dewasi ID account...</p>
          </div>
        ) : !customerUser ? (
          <div className="card-box">
            <h1 style={{ fontSize: '1.3rem', marginBottom: '6px' }}>
              Dewasi ID &mdash; Partner Sign In
            </h1>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Painters, Plumbers &amp; Masons can sign in here to check points and request bank/UPI payouts (after Admin approval).
            </p>

            {authErr && (
              <div className="alert alert-error" style={{ marginBottom: '12px' }}>
                {authErr}
              </div>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={handleGoogle}
              disabled={authBusy}
              style={{ marginBottom: '14px', fontWeight: 700 }}
            >
              Continue with Google (Gmail)
            </button>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <button
                type="button"
                className={`btn btn-sm ${authMode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAuthMode('login')}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`btn btn-sm ${authMode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAuthMode('register')}
              >
                New Partner (Register)
              </button>
            </div>

            <form onSubmit={handlePhoneAuth} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {authMode === 'register' && (
                <div className="form-field">
                  <label>Full Name *</label>
                  <input
                    className="input-control"
                    placeholder="e.g., Raju Painter"
                    value={aName}
                    onChange={(e) => setAName(e.target.value)}
                  />
                </div>
              )}
              <div className="form-field">
                <label>10-Digit Mobile Number *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="input-control"
                  placeholder="10-digit mobile"
                  value={aPhone}
                  onChange={(e) => setAPhone(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Password (min 6 characters) *</label>
                <input
                  type="password"
                  className="input-control"
                  placeholder="Enter password"
                  value={aPass}
                  onChange={(e) => setAPass(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-full" disabled={authBusy}>
                {authBusy ? 'Please wait...' : authMode === 'register' ? 'Register & Continue' : 'Sign In'}
              </button>
            </form>
          </div>
        ) : !karigarMyRegistration || karigarMyRegistration.status !== 'approved' || !karigarMyPortal ? (
          <div className="card-box">
            {karigarMyRegistration?.status === 'pending' && (
              <div className="alert alert-info" style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span>
                  <strong>Pending Admin Approval:</strong> Your Dewasi ID request for{' '}
                  <strong>{karigarMyRegistration.name}</strong> ({karigarMyRegistration.trade}) is waiting for shop owner approval.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadKarigarPortalData(customerUser.uid)}
                >
                  Check Status
                </button>
              </div>
            )}

            {karigarMyRegistration?.status === 'rejected' && (
              <div className="alert alert-error" style={{ marginBottom: '16px' }}>
                Your previous request was not approved. Please contact DEWASI MART or update your details below.
              </div>
            )}

            <h2 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>
              {karigarMyRegistration ? 'Your Partner & Bank Details' : 'Apply for Dewasi ID (Karigar Loyalty)'}
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Submit your details once. After DEWASI MART Admin approves your ID, you can view your points and request bank payouts here.
            </p>

            <form onSubmit={handleRegistrationSubmit} className="form-grid">
              <div className="form-field">
                <label>Full Name *</label>
                <input
                  className="input-control"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>10-Digit Mobile / WhatsApp *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="input-control"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Trade / Work</label>
                <select
                  className="select-control"
                  value={regTrade}
                  onChange={(e) => setRegTrade(e.target.value)}
                >
                  <option value="Painter">Painter</option>
                  <option value="Plumber">Plumber</option>
                  <option value="Mason">Mason / Contractor</option>
                </select>
              </div>
              <div className="form-field">
                <label>UPI ID (PhonePe / GPay / Paytm)</label>
                <input
                  className="input-control"
                  placeholder="e.g., 9876543210@ybl"
                  value={regUpi}
                  onChange={(e) => setRegUpi(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Bank Account Holder Name</label>
                <input
                  className="input-control"
                  value={regBankHolder}
                  onChange={(e) => setRegBankHolder(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Bank Account Number</label>
                <input
                  className="input-control"
                  inputMode="numeric"
                  value={regBankAcc}
                  onChange={(e) => setRegBankAcc(e.target.value)}
                />
              </div>
              <div className="form-field full">
                <label>Bank IFSC Code</label>
                <input
                  className="input-control"
                  placeholder="e.g., SBIN0001234"
                  value={regBankIfsc}
                  onChange={(e) => setRegBankIfsc(e.target.value)}
                />
              </div>
              <div className="form-field full">
                <button type="submit" className="btn btn-primary btn-full" disabled={savingReg}>
                  {savingReg
                    ? 'Submitting...'
                    : karigarMyRegistration
                    ? 'Update Details'
                    : 'Submit Dewasi ID for Admin Approval'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <>
            <div
              className="card-box"
              style={{
                marginBottom: '16px',
                background: 'var(--green-soft)',
                borderColor: 'var(--green-border)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <span className="status-pill status-ok">
                    Dewasi ID Active &bull; {karigarMyPortal.trade}
                  </span>
                  {milestoneProgress.currentTier && (
                    <span className="status-pill" style={{ background: '#fef3c7', color: '#92400e' }}>
                      {milestoneProgress.currentTier.title}
                    </span>
                  )}
                </div>
                <h1 style={{ fontSize: '1.3rem' }}>{karigarMyPortal.name}</h1>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Phone: {karigarMyRegistration.phone} &bull; {ptsPerRs} pt = ₹1
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => loadKarigarPortalData(customerUser.uid)}
              >
                Refresh Balance
              </button>
            </div>

            {/* Total Lifetime Points Earned & Gift Target Progress */}
            <div
              className="card-box"
              style={{
                marginBottom: '16px',
                background: 'linear-gradient(135deg, #14532d 0%, #15803d 100%)',
                color: '#ffffff',
                border: 'none',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#bbf7d0', fontWeight: 700 }}>
                    Total Points Earned with DEWASI MART
                  </div>
                  <div style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1.15, marginTop: '4px' }}>
                    {totalEarnedPts.toLocaleString('en-IN')} Points
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#dcfce7', marginTop: '4px' }}>
                    Total Reward Value Earned: <strong>{formatINR(totalEarnedValueRs)}</strong>
                    {redeemedPts > 0 ? ` (${redeemedPts.toLocaleString('en-IN')} pts already paid)` : ''}
                  </div>
                </div>

                {milestoneProgress.nextTier ? (
                  <div style={{ textAlign: 'right', background: 'rgba(255,255,255,0.12)', padding: '10px 14px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '0.74rem', color: '#dcfce7' }}>NEXT GIFT TARGET</div>
                    <strong style={{ fontSize: '1rem' }}>
                      {milestoneProgress.nextTier.title} ({milestoneProgress.nextTier.pts.toLocaleString('en-IN')} pts)
                    </strong>
                    <div style={{ fontSize: '0.78rem', color: '#fde68a', marginTop: '2px' }}>
                      Only {(milestoneProgress.nextTier.pts - unlockedEarnedPts).toLocaleString('en-IN')} pts away!
                    </div>
                  </div>
                ) : (
                  <div style={{ background: 'rgba(255,255,255,0.16)', padding: '10px 14px', borderRadius: '10px', fontWeight: 700 }}>
                    All Gift Targets Unlocked!
                  </div>
                )}
              </div>

              {/* Progress Bar */}
              <div style={{ marginTop: '14px' }}>
                <div style={{ height: '10px', borderRadius: '999px', background: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${milestoneProgress.pct}%`,
                      height: '100%',
                      background: '#fde047',
                      borderRadius: '999px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                  {milestoneProgress.tiers.map((t) => {
                    const hit = unlockedEarnedPts >= t.pts;
                    return (
                      <span
                        key={t.pts}
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: hit ? '#fde047' : 'rgba(255,255,255,0.12)',
                          color: hit ? '#14532d' : '#dcfce7',
                        }}
                      >
                        {hit ? '✓ ' : ''}{t.title} ({t.pts} pts)
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="admin-stats" style={{ marginTop: 0, marginBottom: '16px' }}>
              <div className="stat-card">
                <span>Available to Redeem</span>
                <strong style={{ color: availablePts < 0 ? 'var(--danger)' : 'var(--green-dark)' }}>
                  {availablePts} pts ({formatINR(availableRs)})
                </strong>
              </div>
              <div className="stat-card">
                <span>Total Lifetime Earned</span>
                <strong style={{ color: 'var(--green-dark)' }}>
                  {totalEarnedPts} pts
                </strong>
              </div>
              <div className="stat-card">
                <span>Pending (Customer Bill Unpaid)</span>
                <strong style={{ color: 'var(--amber)' }}>
                  {pendingPts} pts
                </strong>
              </div>
              <div className="stat-card">
                <span>Total Paid to You</span>
                <strong>{formatINR(karigarMyPortal.totalPayoutRupees || 0)}</strong>
              </div>
            </div>

            <div className="card-box" style={{ marginBottom: '16px' }}>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '10px' }}>
                Request Payout to Your Bank / UPI
              </h2>
              {availablePts <= 0 ? (
                <p style={{ fontSize: '0.86rem', color: availablePts < 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                  {availablePts < 0
                    ? `Balance is ${availablePts} pts due to a Sales Return on a bill you already redeemed. Future sales will offset this automatically.`
                    : 'You have 0 unlocked points available to withdraw right now. Points unlock automatically once the bill payment is completed at the shop.'}
                </p>
              ) : (
                <form onSubmit={handleSubmitRedeemRequest} className="form-grid">
                  <div className="form-field">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label>Amount to Request (₹) *</label>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.74rem', padding: '1px 6px', color: 'var(--green-dark)' }}
                        onClick={() => handleReqRsChange(String(availableRs))}
                      >
                        Fill Max ({formatINR(availableRs)})
                      </button>
                    </div>
                    <input
                      type="number"
                      min="1"
                      max={availableRs}
                      className="input-control"
                      placeholder={`Max ₹${availableRs}`}
                      value={reqRs}
                      onChange={(e) => handleReqRsChange(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label>Points Used ({ptsPerRs} pts = ₹1)</label>
                    <input
                      type="number"
                      min="1"
                      max={availablePts}
                      className="input-control"
                      placeholder={`Max ${availablePts} pts`}
                      value={reqPts}
                      onChange={(e) => handleReqPtsChange(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label>UPI ID</label>
                    <input
                      className="input-control"
                      placeholder="e.g., 9876543210@ybl"
                      value={regUpi}
                      onChange={(e) => setRegUpi(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label>Bank Account &amp; IFSC</label>
                    <input
                      className="input-control"
                      placeholder="Account No. & IFSC"
                      value={regBankAcc ? `${regBankAcc}${regBankIfsc ? ' (' + regBankIfsc + ')' : ''}` : ''}
                      onChange={(e) => setRegBankAcc(e.target.value)}
                    />
                  </div>
                  <div className="form-field full">
                    <label>Note (optional)</label>
                    <input
                      className="input-control"
                      placeholder="e.g., Send to my PhonePe"
                      value={reqNote}
                      onChange={(e) => setReqNote(e.target.value)}
                    />
                  </div>
                  <div className="form-field full">
                    <button type="submit" className="btn btn-primary btn-full" disabled={submittingReq}>
                      {submittingReq ? 'Sending Request...' : 'Send Redemption Request to DEWASI MART'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {karigarMyRequests.length > 0 && (
              <div className="card-box" style={{ marginBottom: '16px' }}>
                <h2 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
                  Your Payout Requests ({karigarMyRequests.length})
                </h2>
                <div className="table-wrap">
                  <table className="data-table" style={{ minWidth: '460px' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Points</th>
                        <th>Amount</th>
                        <th>Bank / UPI</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {karigarMyRequests.map((r) => (
                        <tr key={r.id}>
                          <td>{new Date(r.createdAt).toLocaleDateString('en-IN')}</td>
                          <td>{r.pointsRequested} pts</td>
                          <td><strong>{formatINR(r.amountRupees)}</strong></td>
                          <td style={{ fontSize: '0.78rem' }}>
                            {r.upiId || '-'}
                            {r.bankAccount ? ` • A/C: ${r.bankAccount} ${r.bankIfsc || ''}` : ''}
                          </td>
                          <td>
                            <span
                              className={`status-pill ${
                                r.status === 'Paid'
                                  ? 'status-ok'
                                  : r.status === 'Pending'
                                  ? 'status-low'
                                  : 'status-out'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="card-box">
              <h2 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
                Your Points History ({(karigarMyPortal.entries || []).length})
              </h2>
              {(karigarMyPortal.entries || []).length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  No points entries yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table" style={{ minWidth: '420px' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Bill Ref</th>
                        <th>Points</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(karigarMyPortal.entries || []).map((e, idx) => (
                        <tr key={`${e.ref}-${idx}`}>
                          <td>{new Date(e.date).toLocaleDateString('en-IN')}</td>
                          <td><strong>{e.ref}</strong></td>
                          <td>
                            <strong>{e.points} pts</strong>
                            {e.returnedPoints > 0 && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--danger)' }}>
                                Return: &minus;{e.returnedPoints} pts
                              </div>
                            )}
                          </td>
                          <td>
                            <span
                              className={`status-pill ${
                                e.status === 'Unlocked'
                                  ? 'status-ok'
                                  : e.status === 'Pending Customer Payment'
                                  ? 'status-low'
                                  : 'status-out'
                              }`}
                            >
                              {e.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}