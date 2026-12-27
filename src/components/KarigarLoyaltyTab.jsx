import React, { useMemo, useState } from 'react';
import { formatINR } from '../context/StoreContext';
import {
  buildKarigarSummaries,
  calculateBillKarigarReward,
  DEFAULT_LOYALTY_SETTINGS,
} from '../utils/karigarLoyalty';
import { CloseIcon } from './Icons';

const DEFAULT_GIFT_TIERS = [
  { pts: 500, title: 'Bronze Partner', gift: 'Starter Gift Target' },
  { pts: 1500, title: 'Silver Partner', gift: 'Silver Gift Target' },
  { pts: 3000, title: 'Gold Partner', gift: 'Gold Festival Gift' },
  { pts: 5000, title: 'Diamond Partner', gift: 'Mega Annual Gift' },
  { pts: 10000, title: 'Platinum Star', gift: 'VIP Bumper Gift' },
];

export default function KarigarLoyaltyTab({
  karigars = [],
  karigarPoints = [],
  karigarRedemptions = [],
  karigarRegistrations = [],
  karigarRedeemRequests = [],
  loyaltySettings = DEFAULT_LOYALTY_SETTINGS,
  orders = [],
  products = [],
  returns = [],
  categoriesList = [],
  onSaveKarigar,
  onDeleteKarigar,
  onAwardBillPoints,
  onDeletePointEntry,
  onRedeemPoints,
  onDeleteRedemption,
  onApproveRegistration,
  onRejectRegistration,
  onHandleRedeemRequest,
  onSaveLoyaltySettings,
  showToast,
}) {
  const [search, setSearch] = useState('');
  const [tradeFilter, setTradeFilter] = useState('All');
  const [sortBy, setSortBy] = useState('earned'); // 'earned' | 'available' | 'name'
  const [expandedId, setExpandedId] = useState(null);
  const [linkTargets, setLinkTargets] = useState({});
  const [busyActionId, setBusyActionId] = useState('');

  // Settings Panel
  const [showSettings, setShowSettings] = useState(false);
  const [profitPctInput, setProfitPctInput] = useState(
    String(loyaltySettings?.defaultProfitPct ?? 10)
  );
  const [pointsPerRsInput, setPointsPerRsInput] = useState(
    String(loyaltySettings?.pointsPerRupee ?? 1)
  );
  const [catPctInputs, setCatPctInputs] = useState(
    loyaltySettings?.categoryProfitPct || {}
  );
  const [tiersInput, setTiersInput] = useState(() =>
    Array.isArray(loyaltySettings?.giftMilestones) &&
    loyaltySettings.giftMilestones.length > 0
      ? loyaltySettings.giftMilestones
      : DEFAULT_GIFT_TIERS
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Add Karigar Form
  const [showAddKarigar, setShowAddKarigar] = useState(false);
  const [kName, setKName] = useState('');
  const [kPhone, setKPhone] = useState('');
  const [kTrade, setKTrade] = useState('Painter');
  const [kNotes, setKNotes] = useState('');
  const [savingKarigar, setSavingKarigar] = useState(false);

  // Edit Existing Karigar Modal
  const [editTarget, setEditTarget] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTrade, setEditTrade] = useState('Painter');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Tag Existing Bill Modal
  const [showTagBill, setShowTagBill] = useState(false);
  const [billSearch, setBillSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedKarigarId, setSelectedKarigarId] = useState('');
  const [taggingBill, setTaggingBill] = useState(false);

  // Redeem Modal
  const [redeemTarget, setRedeemTarget] = useState(null);
  const [redeemRs, setRedeemRs] = useState('');
  const [redeemPts, setRedeemPts] = useState('');
  const [redeemMode, setRedeemMode] = useState('Cash');
  const [redeemNote, setRedeemNote] = useState('');
  const [savingRedeem, setSavingRedeem] = useState(false);

  const ptsPerRs = Math.max(0.01, Number(loyaltySettings?.pointsPerRupee ?? 1) || 1);

  const activeTiers = useMemo(() => {
    const base =
      Array.isArray(loyaltySettings?.giftMilestones) &&
      loyaltySettings.giftMilestones.length > 0
        ? loyaltySettings.giftMilestones
        : DEFAULT_GIFT_TIERS;
    return [...base].sort((a, b) => Number(a.pts) - Number(b.pts));
  }, [loyaltySettings?.giftMilestones]);

  const summaries = useMemo(() => {
    const raw = buildKarigarSummaries({
      karigars,
      karigarPoints,
      karigarRedemptions,
      orders,
      products,
      returns,
      loyaltySettings,
    });
    return raw.map((k) => {
      const unlockedPts = Number(k.unlockedPoints || 0);
      const pendingPts = Number(k.pendingPoints || 0);
      const totalEarnedPts = unlockedPts + pendingPts;
      const achievedTiers = activeTiers.filter((t) => unlockedPts >= Number(t.pts));
      const currentTier =
        achievedTiers.length > 0 ? achievedTiers[achievedTiers.length - 1] : null;
      const nextTier = activeTiers.find((t) => unlockedPts < Number(t.pts)) || null;
      return {
        ...k,
        totalEarnedPts,
        currentTier,
        nextTier,
      };
    });
  }, [
    karigars,
    karigarPoints,
    karigarRedemptions,
    orders,
    products,
    returns,
    loyaltySettings,
    activeTiers,
  ]);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, k) => ({
        totalEarnedPts: acc.totalEarnedPts + k.totalEarnedPts,
        availablePts: acc.availablePts + k.availablePoints,
        pendingPts: acc.pendingPts + k.pendingPoints,
        paidRs: acc.paidRs + k.totalPayoutRupees,
      }),
      { totalEarnedPts: 0, availablePts: 0, pendingPts: 0, paidRs: 0 }
    );
  }, [summaries]);

  const pendingRegistrations = useMemo(
    () => karigarRegistrations.filter((r) => r.status === 'pending'),
    [karigarRegistrations]
  );

  const pendingRedeemRequests = useMemo(
    () => karigarRedeemRequests.filter((r) => r.status === 'Pending'),
    [karigarRedeemRequests]
  );

  const visibleKarigars = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = summaries.filter((k) => {
      const tradeOk = tradeFilter === 'All' || k.trade === tradeFilter;
      const qOk =
        !q ||
        (k.name || '').toLowerCase().includes(q) ||
        (k.phone || '').toLowerCase().includes(q);
      return tradeOk && qOk;
    });

    if (sortBy === 'earned') {
      return [...list].sort((a, b) => b.totalEarnedPts - a.totalEarnedPts);
    }
    if (sortBy === 'available') {
      return [...list].sort((a, b) => b.availablePoints - a.availablePoints);
    }
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [summaries, search, tradeFilter, sortBy]);

  const taggedOrderIds = useMemo(
    () => new Set(karigarPoints.map((p) => p.orderId)),
    [karigarPoints]
  );

  const availableBillsToTag = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    return orders
      .filter((o) => o.status !== 'Cancelled' && !taggedOrderIds.has(o.id))
      .filter(
        (o) =>
          !q ||
          (o.id || '').toLowerCase().includes(q) ||
          (o.customer?.name || '').toLowerCase().includes(q) ||
          (o.customer?.phone || '').toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [orders, taggedOrderIds, billSearch]);

  const previewTagBill = useMemo(() => {
    const order = orders.find((o) => o.id === selectedOrderId);
    if (!order) return null;
    return {
      order,
      calc: calculateBillKarigarReward({
        order,
        products,
        returns,
        loyaltySettings,
      }),
    };
  }, [orders, selectedOrderId, products, returns, loyaltySettings]);

  const karigarPortalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#/karigar`
      : '#/karigar';

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(karigarPortalUrl);
      showToast('Dewasi ID app link copied! Send it on WhatsApp to your Painters & Plumbers.');
    } catch {
      showToast(karigarPortalUrl);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const pct = Math.max(0, Number(profitPctInput) || 0);
    const rate = Number(pointsPerRsInput);
    if (Number.isNaN(rate) || rate <= 0) {
      showToast('Points per ₹1 must be greater than 0.');
      return;
    }

    const cleanCatPcts = {};
    Object.entries(catPctInputs).forEach(([cat, val]) => {
      if (val !== '' && val !== null && val !== undefined) {
        cleanCatPcts[cat] = Math.max(0, Number(val) || 0);
      }
    });

    const cleanTiers = tiersInput
      .filter((t) => Number(t.pts) > 0 && String(t.title || '').trim())
      .map((t) => ({
        pts: Math.round(Number(t.pts)),
        title: String(t.title).trim(),
        gift: String(t.gift || 'Gift Target').trim(),
      }))
      .sort((a, b) => a.pts - b.pts);

    setSavingSettings(true);
    try {
      await onSaveLoyaltySettings({
        defaultProfitPct: pct,
        pointsPerRupee: rate,
        categoryProfitPct: cleanCatPcts,
        giftMilestones: cleanTiers.length > 0 ? cleanTiers : DEFAULT_GIFT_TIERS,
      });
      setShowSettings(false);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddKarigar = async (e) => {
    e.preventDefault();
    if (!kName.trim()) {
      showToast('Enter painter or plumber name.');
      return;
    }
    setSavingKarigar(true);
    try {
      await onSaveKarigar({
        name: kName.trim(),
        phone: kPhone.trim(),
        trade: kTrade,
        notes: kNotes.trim(),
      });
      setKName('');
      setKPhone('');
      setKNotes('');
      setShowAddKarigar(false);
    } finally {
      setSavingKarigar(false);
    }
  };

  const openEditModal = (k) => {
    setEditTarget(k);
    setEditName(k.name || '');
    setEditPhone(k.phone || '');
    setEditTrade(k.trade || 'Painter');
    setEditNotes(k.notes || '');
  };

  const handleConfirmEdit = async (e) => {
    e.preventDefault();
    if (!editTarget || !editName.trim()) {
      showToast('Enter painter or plumber name.');
      return;
    }
    setSavingEdit(true);
    try {
      await onSaveKarigar({
        id: editTarget.id,
        name: editName.trim(),
        phone: editPhone.trim(),
        trade: editTrade,
        notes: editNotes.trim(),
        ...(editTarget.approvedUid ? { approvedUid: editTarget.approvedUid } : {}),
        ...(editTarget.createdAt ? { createdAt: editTarget.createdAt } : {}),
      });
      setEditTarget(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTagBillSubmit = async (e) => {
    e.preventDefault();
    if (!selectedOrderId || !selectedKarigarId) {
      showToast('Select both a bill and a Painter/Plumber.');
      return;
    }
    const order = orders.find((o) => o.id === selectedOrderId);
    const karigar = karigars.find((k) => k.id === selectedKarigarId);
    if (!order || !karigar) return;

    setTaggingBill(true);
    try {
      await onAwardBillPoints(order, karigar);
      setShowTagBill(false);
      setSelectedOrderId('');
      setBillSearch('');
    } finally {
      setTaggingBill(false);
    }
  };

  const openRedeemModal = (k) => {
    setRedeemTarget(k);
    setRedeemRs('');
    setRedeemPts('');
    setRedeemMode('Cash');
    setRedeemNote('');
  };

  const handleRedeemRsChange = (val) => {
    setRedeemRs(val);
    if (val === '') {
      setRedeemPts('');
    } else {
      setRedeemPts(String(Math.round((Number(val) || 0) * ptsPerRs)));
    }
  };

  const handleRedeemPtsChange = (val) => {
    setRedeemPts(val);
    if (val === '') {
      setRedeemRs('');
    } else {
      setRedeemRs(String(Math.round((Number(val) || 0) / ptsPerRs)));
    }
  };

  const handleConfirmRedeem = async (e) => {
    e.preventDefault();
    if (!redeemTarget) return;
    const pts = Math.round(Number(redeemPts) || 0);
    const rs = Math.max(0, Math.round(Number(redeemRs) || 0));
    if (pts <= 0 || pts > redeemTarget.availablePoints) {
      showToast(`Enter valid points between 1 and ${redeemTarget.availablePoints}.`);
      return;
    }
    setSavingRedeem(true);
    try {
      await onRedeemPoints({
        karigar: redeemTarget,
        pointsRedeemed: pts,
        payoutAmount: rs,
        mode: redeemMode,
        note: redeemNote.trim(),
      });
      setRedeemTarget(null);
    } finally {
      setSavingRedeem(false);
    }
  };

  const sendWhatsAppBalance = (k) => {
    const cleanPhone = String(k.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast('Add a valid 10-digit WhatsApp number for this karigar first.');
      return;
    }
    const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = [
      `Namaste ${k.name} ji,`,
      `Your *Dewasi ID (DEWASI MART, Jojawar)* Loyalty update:`,
      ``,
      `Total Lifetime Points Earned: *${k.totalEarnedPts} Points*`,
      k.currentTier ? `Current Level: *${k.currentTier.title}*` : null,
      k.nextTier
        ? `Next Gift Target: *${k.nextTier.title}* (${k.nextTier.pts - k.unlockedPoints} pts away!)`
        : null,
      `Available to Withdraw: *${k.availablePoints} Points (${formatINR(k.availableRupees)})*`,
      k.pendingPoints > 0
        ? `Pending Points (Unlocks after bill payment): *${k.pendingPoints} Points*`
        : null,
      ``,
      `Open & install Dewasi ID app here: ${karigarPortalUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    window.open(
      `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div>
      <div
        className="alert alert-success"
        style={{
          marginBottom: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div>
          <strong>Dewasi ID App Link (Share Only with Painters &amp; Plumbers):</strong>
          <div style={{ fontSize: '0.78rem', marginTop: '2px', wordBreak: 'break-all' }}>
            {karigarPortalUrl}
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyPortalLink}>
          Copy Dewasi ID Link
        </button>
      </div>

      {pendingRegistrations.length > 0 && (
        <div className="card-box" style={{ marginBottom: '16px', borderColor: 'var(--amber)' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px', color: 'var(--amber)' }}>
            Pending Dewasi ID Approvals ({pendingRegistrations.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {pendingRegistrations.map((reg) => {
              const autoMatch = karigars.find(
                (k) =>
                  !k.approvedUid &&
                  ((reg.phone && k.phone === reg.phone) ||
                    (reg.name && (k.name || '').toLowerCase() === reg.name.toLowerCase()))
              );
              const selectedLink = linkTargets[reg.uid] ?? (autoMatch?.id || 'NEW');

              return (
                <div
                  key={reg.uid}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    background: 'var(--surface)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <strong>{reg.name}</strong> ({reg.trade}) &bull; Phone: <strong>{reg.phone}</strong>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {reg.upiId ? `UPI: ${reg.upiId}` : ''}
                      {reg.bankAccount ? ` • A/C: ${reg.bankAccount} (${reg.bankIfsc || ''})` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <select
                      className="select-control"
                      style={{ fontSize: '0.8rem', padding: '5px 8px' }}
                      value={selectedLink}
                      onChange={(e) =>
                        setLinkTargets((prev) => ({ ...prev, [reg.uid]: e.target.value }))
                      }
                    >
                      <option value="NEW">+ Create New Karigar Profile</option>
                      {karigars.map((k) => (
                        <option key={k.id} value={k.id}>
                          Link to existing: {k.name} ({k.phone || k.trade})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyActionId === reg.uid}
                      onClick={async () => {
                        setBusyActionId(reg.uid);
                        try {
                          await onApproveRegistration(reg, selectedLink);
                        } finally {
                          setBusyActionId('');
                        }
                      }}
                    >
                      {busyActionId === reg.uid ? 'Approving...' : 'Approve ID'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyActionId === reg.uid}
                      onClick={() => onRejectRegistration(reg.uid)}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {pendingRedeemRequests.length > 0 && (
        <div className="card-box" style={{ marginBottom: '16px', borderColor: 'var(--green)' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px', color: 'var(--green-dark)' }}>
            Payout / Redemption Requests from Dewasi ID ({pendingRedeemRequests.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {pendingRedeemRequests.map((req) => (
              <div
                key={req.id}
                style={{
                  border: '1px solid var(--green-border)',
                  borderRadius: '8px',
                  padding: '12px',
                  background: 'var(--green-soft)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div>
                  <strong style={{ fontSize: '1rem' }}>{req.karigarName}</strong> ({req.karigarPhone})
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--green-dark)', marginTop: '2px' }}>
                    Requested: {formatINR(req.amountRupees)} ({req.pointsRequested} pts)
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text)', marginTop: '3px' }}>
                    {req.upiId && <span><strong>UPI:</strong> {req.upiId} </span>}
                    {req.bankAccount && (
                      <span>
                        &bull; <strong>Bank A/C:</strong> {req.bankAccount}{' '}
                        {req.bankIfsc ? `(${req.bankIfsc})` : ''}{' '}
                        {req.bankHolder ? `— ${req.bankHolder}` : ''}
                      </span>
                    )}
                    {req.note && <div>Note: {req.note}</div>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyActionId === req.id}
                    onClick={async () => {
                      setBusyActionId(req.id);
                      try {
                        await onHandleRedeemRequest(req, 'Paid', 'UPI / Bank');
                      } finally {
                        setBusyActionId('');
                      }
                    }}
                  >
                    Mark Paid (Bank / UPI)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyActionId === req.id}
                    onClick={async () => {
                      setBusyActionId(req.id);
                      try {
                        await onHandleRedeemRequest(req, 'Paid', 'Cash');
                      } finally {
                        setBusyActionId('');
                      }
                    }}
                  >
                    Mark Paid (Cash)
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busyActionId === req.id}
                    onClick={() => onHandleRedeemRequest(req, 'Rejected')}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="admin-stats" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <span>Total Lifetime Points Awarded ({karigars.length} partners)</span>
          <strong style={{ color: 'var(--green-dark)' }}>
            {totals.totalEarnedPts.toLocaleString('en-IN')} pts
          </strong>
        </div>
        <div className="stat-card">
          <span>Unlocked Points (Payable)</span>
          <strong style={{ color: 'var(--green-dark)' }}>
            {totals.availablePts} pts ({formatINR(Math.round(totals.availablePts / ptsPerRs))})
          </strong>
        </div>
        <div className="stat-card">
          <span>Pending (Udhaar Unpaid)</span>
          <strong style={{ color: 'var(--amber)' }}>{totals.pendingPts} pts</strong>
        </div>
        <div className="stat-card">
          <span>Total Cash/Bank Paid</span>
          <strong>{formatINR(totals.paidRs)}</strong>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAddKarigar(!showAddKarigar)}
          >
            {showAddKarigar ? 'Close Form' : '+ Add Painter / Plumber'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (karigars.length === 0) {
                showToast('Add a Painter or Plumber first.');
                setShowAddKarigar(true);
                return;
              }
              setSelectedKarigarId(karigars[0]?.id || '');
              setShowTagBill(!showTagBill);
            }}
          >
            + Link Existing Bill / Order
          </button>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${showSettings ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setProfitPctInput(String(loyaltySettings?.defaultProfitPct ?? 10));
            setPointsPerRsInput(String(loyaltySettings?.pointsPerRupee ?? 1));
            setCatPctInputs(loyaltySettings?.categoryProfitPct || {});
            setTiersInput(
              Array.isArray(loyaltySettings?.giftMilestones) &&
                loyaltySettings.giftMilestones.length > 0
                ? loyaltySettings.giftMilestones
                : DEFAULT_GIFT_TIERS
            );
            setShowSettings(!showSettings);
          }}
        >
          Points &amp; Gift Targets ({loyaltySettings?.defaultProfitPct ?? 10}% Profit &bull; {ptsPerRs} pt = ₹1)
        </button>
      </div>

      {showSettings && (
        <form
          onSubmit={handleSaveSettings}
          className="card-box"
          style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
            Loyalty Points &amp; Gift Target Settings (Editable Anytime)
          </h3>
          <div className="form-grid" style={{ marginBottom: '12px' }}>
            <div className="form-field">
              <label>Default Profit Share % (e.g. 10 = 10% of Profit)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                className="input-control"
                value={profitPctInput}
                onChange={(e) => setProfitPctInput(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Points per ₹1 Reward (e.g. 1 = 1pt/₹1, 5 = 5pts/₹1)</label>
              <input
                type="number"
                min="0.01"
                step="any"
                className="input-control"
                value={pointsPerRsInput}
                onChange={(e) => setPointsPerRsInput(e.target.value)}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--green-dark)', fontWeight: 600 }}>
                Currently: 100 Points = {formatINR(Math.round(100 / (Number(pointsPerRsInput) || 1)))}
              </span>
            </div>
          </div>

          <div style={{ marginBottom: '14px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <strong style={{ fontSize: '0.84rem' }}>
                Gift &amp; Target Milestones (Shown inside Karigar&apos;s Dewasi ID App):
              </strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setTiersInput((prev) => [
                    ...prev,
                    { pts: 15000, title: 'Super Star', gift: 'Gift Target' },
                  ])
                }
              >
                + Add Milestone
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {tiersInput.map((t, idx) => (
                <div
                  key={idx}
                  style={{ display: 'grid', gridTemplateColumns: '110px 1fr 1fr auto', gap: '6px', alignItems: 'center' }}
                >
                  <input
                    type="number"
                    min="1"
                    className="input-control"
                    style={{ padding: '6px 8px', fontSize: '0.82rem', fontWeight: 700 }}
                    placeholder="Points"
                    value={t.pts}
                    onChange={(e) =>
                      setTiersInput((prev) =>
                        prev.map((x, k) => (k === idx ? { ...x, pts: e.target.value } : x))
                      )
                    }
                  />
                  <input
                    className="input-control"
                    style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                    placeholder="Level Title (e.g. Gold Partner)"
                    value={t.title}
                    onChange={(e) =>
                      setTiersInput((prev) =>
                        prev.map((x, k) => (k === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                  />
                  <input
                    className="input-control"
                    style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                    placeholder="Gift Note"
                    value={t.gift || ''}
                    onChange={(e) =>
                      setTiersInput((prev) =>
                        prev.map((x, k) => (k === idx ? { ...x, gift: e.target.value } : x))
                      )
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() =>
                      setTiersInput((prev) => prev.filter((_, k) => k !== idx))
                    }
                  >
                    X
                  </button>
                </div>
              ))}
            </div>
          </div>

          {categoriesList.length > 0 && (
            <div style={{ marginBottom: '12px' }}>
              <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: '6px' }}>
                Optional Category Profit % Override (leave blank to use default {profitPctInput || 0}%):
              </strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '8px' }}>
                {categoriesList.map((c) => (
                  <div key={c.id} className="form-field">
                    <label style={{ fontSize: '0.75rem' }}>{c.name} (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      className="input-control"
                      style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                      placeholder={`Default (${profitPctInput || 0}%)`}
                      value={catPctInputs[c.name] ?? ''}
                      onChange={(e) =>
                        setCatPctInputs((prev) => ({ ...prev, [c.name]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingSettings}>
              {savingSettings ? 'Saving...' : 'Save Points & Milestones'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowSettings(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showAddKarigar && (
        <form
          onSubmit={handleAddKarigar}
          className="card-box"
          style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>Add Painter / Plumber</h3>
          <div className="form-grid">
            <div className="form-field">
              <label>Full Name *</label>
              <input
                className="input-control"
                placeholder="e.g., Raju Painter"
                value={kName}
                onChange={(e) => setKName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-field">
              <label>10-Digit WhatsApp Phone</label>
              <input
                type="tel"
                maxLength={10}
                className="input-control"
                placeholder="10-digit mobile"
                value={kPhone}
                onChange={(e) => setKPhone(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Trade / Work</label>
              <select
                className="select-control"
                value={kTrade}
                onChange={(e) => setKTrade(e.target.value)}
              >
                <option value="Painter">Painter</option>
                <option value="Plumber">Plumber</option>
                <option value="Mason">Mason / Contractor</option>
              </select>
            </div>
            <div className="form-field">
              <label>Notes (optional)</label>
              <input
                className="input-control"
                placeholder="e.g., Jojawar area"
                value={kNotes}
                onChange={(e) => setKNotes(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingKarigar}>
              {savingKarigar ? 'Saving...' : 'Save Painter / Plumber'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddKarigar(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showTagBill && (
        <form
          onSubmit={handleTagBillSubmit}
          className="card-box"
          style={{ marginBottom: '16px', borderColor: 'var(--green)' }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '10px' }}>
            Link an Existing Bill / Website Order to a Painter or Plumber
          </h3>
          <div className="form-grid" style={{ marginBottom: '10px' }}>
            <div className="form-field">
              <label>1. Choose Painter / Plumber</label>
              <select
                className="select-control"
                value={selectedKarigarId}
                onChange={(e) => setSelectedKarigarId(e.target.value)}
              >
                {karigars.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.trade})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>2. Search Bill ID or Customer</label>
              <input
                className="input-control"
                placeholder="Search DM-BILL / DM-ORD / customer..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
            {availableBillsToTag.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`btn btn-sm ${selectedOrderId === b.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setSelectedOrderId(b.id)}
              >
                {b.id} &bull; {b.customer?.name} ({formatINR(b.total)})
              </button>
            ))}
          </div>

          {previewTagBill && (
            <div className="alert alert-success" style={{ marginBottom: '12px' }}>
              Bill <strong>{previewTagBill.order.id}</strong> &bull; Composition Profit:{' '}
              <strong>{formatINR(previewTagBill.calc.billProfit)}</strong> &bull; Reward:{' '}
              <strong>
                {previewTagBill.calc.points} pts ({formatINR(previewTagBill.calc.rewardRupees)})
              </strong>{' '}
              ({previewTagBill.calc.isPaid ? 'Unlocks Immediately' : 'Pending Customer Payment'})
              {previewTagBill.calc.missingCostItems.length > 0 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--amber)', marginTop: '4px' }}>
                  Note: Purchase Cost missing for: {previewTagBill.calc.missingCostItems.join(', ')} (0 pts awarded for missing-cost items)
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={taggingBill || !selectedOrderId || !selectedKarigarId}
            >
              {taggingBill ? 'Linking...' : 'Award Points Privately'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowTagBill(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card-box" style={{ padding: '12px 16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <input
            className="input-control"
            style={{ flex: '1 1 200px' }}
            placeholder="Search painter or plumber by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {['All', 'Painter', 'Plumber', 'Mason'].map((t) => (
            <button
              key={t}
              type="button"
              className={`btn btn-sm ${tradeFilter === t ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTradeFilter(t)}
            >
              {t}
            </button>
          ))}
          <select
            className="select-control"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="earned">Sort: Highest Total Earned</option>
            <option value="available">Sort: Highest Balance Due</option>
            <option value="name">Sort: Name (A - Z)</option>
          </select>
        </div>
      </div>

      {visibleKarigars.length === 0 ? (
        <div className="card-box" style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
          No Painters or Plumbers added yet. Click <strong>+ Add Painter / Plumber</strong> above!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {visibleKarigars.map((k) => {
            const isOpen = expandedId === k.id;
            return (
              <div key={k.id} className="card-box" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', alignItems: 'center' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.05rem' }}>{k.name}</strong>
                      <span className="status-pill status-ok">{k.trade || 'Painter'}</span>
                      {k.approvedUid && (
                        <span className="status-pill status-ok" style={{ fontSize: '0.68rem' }}>
                          Dewasi ID Active
                        </span>
                      )}
                      {k.currentTier && (
                        <span
                          className="status-pill"
                          style={{ fontSize: '0.68rem', background: '#fef3c7', color: '#92400e' }}
                        >
                          {k.currentTier.title}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Phone: <strong>{k.phone || '-'}</strong> &bull; {k.entries.length} bill(s)
                      {k.notes ? ` • ${k.notes}` : ''}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--green-dark)', fontWeight: 700, marginTop: '3px' }}>
                      Total Earned: {k.totalEarnedPts.toLocaleString('en-IN')} pts ({formatINR(k.unlockedRupees)})
                      {k.nextTier
                        ? ` • Next Gift: ${k.nextTier.title} (${Math.max(0, k.nextTier.pts - k.unlockedPoints)} pts left)`
                        : ' • All Targets Hit!'}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-light)', marginTop: '2px' }}>
                      Paid Out: {formatINR(k.redeemedRupees)} &bull; Remaining: {formatINR(k.availableRupees)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                    <div style={{ textAlign: 'right', marginRight: '8px' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        UNLOCKED BALANCE
                      </div>
                      <strong
                        style={{
                          fontSize: '1.1rem',
                          color: k.availablePoints < 0 ? 'var(--danger)' : 'var(--green-dark)',
                        }}
                      >
                        {k.availablePoints} pts ({formatINR(k.availableRupees)})
                      </strong>
                      {k.availablePoints < 0 && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--danger)', fontWeight: 600 }}>
                          Adjusted for Sales Return
                        </div>
                      )}
                      {k.pendingPoints > 0 && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--amber)', fontWeight: 600 }}>
                          + {k.pendingPoints} pts Pending Udhaar
                        </div>
                      )}
                    </div>

                    {k.availablePoints > 0 && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openRedeemModal(k)}
                      >
                        Redeem / Pay
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => sendWhatsAppBalance(k)}
                    >
                      WhatsApp Balance
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditModal(k)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setExpandedId(isOpen ? null : k.id)}
                    >
                      {isOpen ? 'Hide ▲' : 'History ▼'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        if (window.confirm(`Delete karigar "${k.name}"?`)) {
                          onDeleteKarigar(k.id);
                        }
                      }}
                    >
                      Del
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
                    <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: '8px' }}>
                      Bills &amp; Points History
                    </strong>
                    {k.entries.length === 0 ? (
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                        No bills linked yet.
                      </p>
                    ) : (
                      <div className="table-wrap" style={{ marginBottom: '14px' }}>
                        <table className="data-table" style={{ minWidth: '560px' }}>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Bill Ref</th>
                              <th>Bill Total</th>
                              <th>Your Profit</th>
                              <th>Points (Value)</th>
                              <th>Status</th>
                              <th>Del</th>
                            </tr>
                          </thead>
                          <tbody>
                            {k.entries.map((entry) => (
                              <tr key={entry.id}>
                                <td>{new Date(entry.orderDate).toLocaleDateString('en-IN')}</td>
                                <td><strong>{entry.orderId}</strong></td>
                                <td>{formatINR(entry.billTotal)}</td>
                                <td>{formatINR(entry.effectiveProfit)}</td>
                                <td>
                                  <strong>{entry.effectivePoints} pts</strong>{' '}
                                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                    ({formatINR(entry.effectiveRewardRs)})
                                  </span>
                                  {entry.returnedPoints > 0 && (
                                    <div style={{ fontSize: '0.72rem', color: 'var(--danger)' }}>
                                      Sales Return: &minus;{entry.returnedPoints} pts
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`status-pill ${
                                      entry.effectiveStatus === 'Unlocked'
                                        ? 'status-ok'
                                        : entry.effectiveStatus === 'Pending Customer Payment'
                                        ? 'status-low'
                                        : 'status-out'
                                    }`}
                                  >
                                    {entry.effectiveStatus}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => {
                                      if (window.confirm(`Remove points entry for ${entry.orderId}?`)) {
                                        onDeletePointEntry(entry.id);
                                      }
                                    }}
                                  >
                                    Del
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {k.redemptions.length > 0 && (
                      <>
                        <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '6px' }}>
                          Reward Payouts / Redemptions
                        </strong>
                        <div className="table-wrap">
                          <table className="data-table" style={{ minWidth: '460px' }}>
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Points Redeemed</th>
                                <th>Payout Value</th>
                                <th>Mode &amp; Note</th>
                                <th>Del</th>
                              </tr>
                            </thead>
                            <tbody>
                              {k.redemptions.map((r) => (
                                <tr key={r.id}>
                                  <td>{new Date(r.createdAt).toLocaleDateString('en-IN')}</td>
                                  <td>{r.pointsRedeemed} pts</td>
                                  <td><strong>{formatINR(r.payoutAmount)}</strong></td>
                                  <td>{r.mode}{r.note ? ` — ${r.note}` : ''}</td>
                                  <td>
                                    {onDeleteRedemption && (
                                      <button
                                        type="button"
                                        className="btn btn-danger btn-sm"
                                        onClick={() => {
                                          if (window.confirm(`Delete this redemption (${formatINR(r.payoutAmount)}) and restore points?`)) {
                                            onDeleteRedemption(r.id);
                                          }
                                        }}
                                      >
                                        Del
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(16, 24, 20, 0.58)',
            zIndex: 85,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
          }}
          onClick={() => setEditTarget(null)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '460px', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.12rem' }}>Edit Karigar Profile</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditTarget(null)}>
                <CloseIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmEdit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="form-field">
                <label>Full Name *</label>
                <input
                  className="input-control"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="form-field">
                <label>10-Digit Phone</label>
                <input
                  type="tel"
                  maxLength={10}
                  className="input-control"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>Trade / Role</label>
                <select
                  className="select-control"
                  value={editTrade}
                  onChange={(e) => setEditTrade(e.target.value)}
                >
                  <option value="Painter">Painter</option>
                  <option value="Plumber">Plumber</option>
                  <option value="Mason">Mason / Contractor</option>
                </select>
              </div>
              <div className="form-field">
                <label>Notes / UPI</label>
                <input
                  className="input-control"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setEditTarget(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {redeemTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(16, 24, 20, 0.58)',
            zIndex: 85,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
          }}
          onClick={() => setRedeemTarget(null)}
        >
          <div
            className="card-box"
            style={{ width: '100%', maxWidth: '460px', boxShadow: 'var(--shadow-lg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.12rem' }}>Pay / Redeem Karigar Points</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRedeemTarget(null)}>
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="alert alert-success" style={{ marginBottom: '12px' }}>
              Karigar: <strong>{redeemTarget.name}</strong> ({redeemTarget.trade})
              <br />
              Unlocked Balance: <strong>{redeemTarget.availablePoints} pts</strong> ({formatINR(redeemTarget.availableRupees)})
            </div>

            <form onSubmit={handleConfirmRedeem} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Amount Paid (₹) *</label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.72rem', padding: '1px 5px', color: 'var(--green-dark)' }}
                      onClick={() => handleRedeemRsChange(String(redeemTarget.availableRupees))}
                    >
                      Fill All
                    </button>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max={redeemTarget.availableRupees}
                    className="input-control"
                    placeholder={`Enter ₹ (max ${redeemTarget.availableRupees})`}
                    value={redeemRs}
                    onChange={(e) => handleRedeemRsChange(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-field">
                  <label>Points Deducted</label>
                  <input
                    type="number"
                    min="1"
                    max={redeemTarget.availablePoints}
                    className="input-control"
                    placeholder={`Max ${redeemTarget.availablePoints}`}
                    value={redeemPts}
                    onChange={(e) => handleRedeemPtsChange(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field">
                <label>Redemption Mode</label>
                <select
                  className="select-control"
                  value={redeemMode}
                  onChange={(e) => setRedeemMode(e.target.value)}
                >
                  <option value="Cash">Cash Payout (Auto-adds to Cash Book)</option>
                  <option value="UPI / Bank">UPI / Bank Transfer (Auto-adds to Cash Book)</option>
                  <option value="Tools / Gift">Tools / Gift Given</option>
                  <option value="Khata Adjust">Adjust Against Personal Khata</option>
                </select>
              </div>

              <div className="form-field">
                <label>Note / Remarks (optional — NOT the ₹ amount)</label>
                <input
                  className="input-control"
                  placeholder="e.g., Diwali settlement, Roller + Brush gift"
                  value={redeemNote}
                  onChange={(e) => setRedeemNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button type="submit" className="btn btn-primary btn-full" disabled={savingRedeem}>
                  {savingRedeem ? 'Saving...' : 'Confirm Redemption'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setRedeemTarget(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}