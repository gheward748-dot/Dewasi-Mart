export const DEFAULT_LOYALTY_SETTINGS = {
  defaultProfitPct: 10, // 10% of gross profit
  pointsPerRupee: 1,    // 1 Point = Rs. 1 (change anytime, e.g. 5 = 5 Pts per Rs. 1)
  categoryProfitPct: {},
};

export function isOrderPaidInFull(order) {
  if (!order || order.status === 'Cancelled') return false;
  const hasPaidField =
    order.paidAmount !== undefined &&
    order.paidAmount !== null &&
    order.paidAmount !== '';
  if (!hasPaidField) return false;

  const total = Math.max(0, Number(order.total) || 0);
  const paid = Math.max(0, Number(order.paidAmount) || 0);
  const retCredit = Math.max(0, Number(order.returnCreditApplied) || 0);
  return total - paid - retCredit <= 0;
}

export function calculateBillKarigarReward({
  order,
  products = [],
  returns = [],
  loyaltySettings = DEFAULT_LOYALTY_SETTINGS,
  overridePointsPerRupee = null,
}) {
  if (!order || order.status === 'Cancelled') {
    return {
      isCancelled: true,
      isPaid: false,
      billProfit: 0,
      rewardRupees: 0,
      returnedRewardRupees: 0,
      points: 0,
      returnedPoints: 0,
      missingCostItems: [],
    };
  }

  const productMap = {};
  products.forEach((p) => {
    productMap[p.id] = p;
  });

  const defaultPct = Math.max(0, Number(loyaltySettings?.defaultProfitPct ?? 10) || 0);
  const catPcts = loyaltySettings?.categoryProfitPct || {};
  const ptsPerRs = Math.max(
    0.01,
    Number(overridePointsPerRupee ?? loyaltySettings?.pointsPerRupee ?? 1) || 1
  );

  const items = order.items || [];
  const itemsSubtotal = items.reduce(
    (sum, i) => sum + Math.max(0, Number(i.price) || 0) * Math.max(0, Number(i.quantity) || 0),
    0
  );
  const billDiscount = Math.max(0, Number(order.discount) || 0);
  const discountRatio = itemsSubtotal > 0 ? Math.min(1, billDiscount / itemsSubtotal) : 0;

  let billProfit = 0;
  let rewardRupees = 0;
  const missingCostItems = [];

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) continue;

    const prod = productMap[item.productId];
    const variant =
      item.variantId && Array.isArray(prod?.variants)
        ? prod.variants.find((v) => v.id === item.variantId) || null
        : null;

    const unitCost =
      Number(item.costPrice) > 0
        ? Number(item.costPrice)
        : Number(variant?.purchasePrice || prod?.purchasePrice || 0);

    if (unitCost <= 0) {
      missingCostItems.push(item.name || 'Item');
      continue;
    }

    const lineGross = Math.max(0, Number(item.price) || 0) * qty;
    const lineNetSale = Math.max(0, lineGross * (1 - discountRatio));
    const lineCost = unitCost * qty;
    const lineProfit = lineNetSale - lineCost;

    const cat = item.category || prod?.category || '';
    const pctRaw = catPcts[cat];
    const pct =
      pctRaw !== undefined && pctRaw !== null && pctRaw !== ''
        ? Math.max(0, Number(pctRaw) || 0)
        : defaultPct;

    billProfit += lineProfit;
    rewardRupees += lineProfit * (pct / 100);
  }

  // Subtract returned items for this bill
  let returnedProfitTotal = 0;
  let returnedRewardTotal = 0;
  const orderReturns = returns.filter((r) => r.orderId === order.id);

  for (const ret of orderReturns) {
    for (const item of ret.items || []) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;

      const prod = productMap[item.productId];
      const variant =
        item.variantId && Array.isArray(prod?.variants)
          ? prod.variants.find((v) => v.id === item.variantId) || null
          : null;

      const unitCost =
        Number(item.costPrice) > 0
          ? Number(item.costPrice)
          : Number(variant?.purchasePrice || prod?.purchasePrice || 0);

      if (unitCost <= 0) continue;

      const retGross = Math.max(0, Number(item.price) || 0) * qty;
      const retNetSale = Math.max(0, retGross * (1 - discountRatio));
      const retProfit = retNetSale - unitCost * qty;

      const cat = item.category || prod?.category || '';
      const pctRaw = catPcts[cat];
      const pct =
        pctRaw !== undefined && pctRaw !== null && pctRaw !== ''
          ? Math.max(0, Number(pctRaw) || 0)
          : defaultPct;

      returnedProfitTotal += retProfit;
      returnedRewardTotal += Math.max(0, retProfit * (pct / 100));
    }
  }

  const netProfit = Math.round(billProfit - returnedProfitTotal);
  const netRewardRs = Math.max(0, rewardRupees - returnedRewardTotal);
  const safeReturnedRs = Math.max(0, Math.round(returnedRewardTotal));
  const points = Math.round(netRewardRs * ptsPerRs);
  const returnedPoints = Math.round(safeReturnedRs * ptsPerRs);

  return {
    isCancelled: false,
    isPaid: isOrderPaidInFull(order),
    billProfit: netProfit,
    rewardRupees: Math.round(netRewardRs),
    returnedRewardRupees: safeReturnedRs,
    points,
    returnedPoints,
    missingCostItems,
  };
}

export function buildKarigarSummaries({
  karigars = [],
  karigarPoints = [],
  karigarRedemptions = [],
  orders = [],
  products = [],
  returns = [],
  loyaltySettings = DEFAULT_LOYALTY_SETTINGS,
}) {
  const orderMap = {};
  orders.forEach((o) => {
    orderMap[o.id] = o;
  });

  const ptsPerRs = Math.max(0.01, Number(loyaltySettings?.pointsPerRupee ?? 1) || 1);

  const summaryMap = {};
  karigars.forEach((k) => {
    summaryMap[k.id] = {
      ...k,
      unlockedRupees: 0,
      pendingRupees: 0,
      redeemedRupees: 0,
      unlockedPoints: 0,
      pendingPoints: 0,
      redeemedPoints: 0,
      availablePoints: 0,
      availableRupees: 0,
      totalPayoutRupees: 0,
      entries: [],
      redemptions: [],
    };
  });

  karigarPoints.forEach((entry) => {
    if (!summaryMap[entry.karigarId]) {
      summaryMap[entry.karigarId] = {
        id: entry.karigarId,
        name: entry.karigarName || 'Unknown Karigar',
        phone: entry.karigarPhone || '-',
        trade: entry.trade || 'Painter',
        unlockedRupees: 0,
        pendingRupees: 0,
        redeemedRupees: 0,
        unlockedPoints: 0,
        pendingPoints: 0,
        redeemedPoints: 0,
        availablePoints: 0,
        availableRupees: 0,
        totalPayoutRupees: 0,
        entries: [],
        redemptions: [],
      };
    }

    const target = summaryMap[entry.karigarId];
    const order = orderMap[entry.orderId];

    let effectiveStatus = 'Pending Customer Payment';
    let effectiveRewardRs = Math.round(
      (Number(entry.pointsEarned) || 0) /
        Math.max(0.01, Number(entry.pointsPerRupeeUsed || ptsPerRs) || 1)
    );
    let effectiveProfit = Number(entry.billProfit) || 0;
    let returnedPoints = 0;
    let missingCostItems = [];

    if (order) {
      if (order.status === 'Cancelled') {
        effectiveStatus = 'Bill Cancelled';
        effectiveRewardRs = 0;
        effectiveProfit = 0;
      } else {
        const liveCalc = calculateBillKarigarReward({
          order,
          products,
          returns,
          loyaltySettings: {
            ...loyaltySettings,
            defaultProfitPct: entry.rewardPctUsed ?? loyaltySettings.defaultProfitPct,
          },
          overridePointsPerRupee: ptsPerRs,
        });
        effectiveRewardRs = liveCalc.rewardRupees;
        effectiveProfit = liveCalc.billProfit;
        returnedPoints = liveCalc.returnedPoints;
        missingCostItems = liveCalc.missingCostItems;
        effectiveStatus = liveCalc.isPaid ? 'Unlocked' : 'Pending Customer Payment';
      }
    }

    const effectivePoints = Math.round(effectiveRewardRs * ptsPerRs);

    if (effectiveStatus === 'Unlocked') {
      target.unlockedRupees += effectiveRewardRs;
      target.unlockedPoints += effectivePoints;
    } else if (effectiveStatus === 'Pending Customer Payment') {
      target.pendingRupees += effectiveRewardRs;
      target.pendingPoints += effectivePoints;
    }

    target.entries.push({
      ...entry,
      orderDate: order?.createdAt || entry.createdAt,
      billTotal: order?.total ?? entry.billTotal ?? 0,
      effectiveProfit,
      effectiveRewardRs,
      effectivePoints,
      returnedPoints,
      effectiveStatus,
      missingCostItems,
    });
  });

  karigarRedemptions.forEach((red) => {
    const target = summaryMap[red.karigarId];
    if (!target) return;
    const paidRs = Number(red.payoutAmount) || 0;
    const pts = Number(red.pointsRedeemed) || 0;
    target.redeemedRupees += paidRs > 0 ? paidRs : Math.round(pts / ptsPerRs);
    target.redeemedPoints += pts;
    target.totalPayoutRupees += paidRs;
    target.redemptions.push(red);
  });

  return Object.values(summaryMap)
    .map((k) => {
      // Allow negative clawback if karigar already redeemed points before a sales return
      const availableRupees = Math.round(k.unlockedRupees - k.redeemedRupees);
      const availablePoints = Math.round(availableRupees * ptsPerRs);
      return {
        ...k,
        availablePoints,
        availableRupees,
        entries: [...k.entries].sort(
          (a, b) => new Date(b.orderDate) - new Date(a.orderDate)
        ),
        redemptions: [...k.redemptions].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        ),
      };
    })
    .sort((a, b) => b.availablePoints - a.availablePoints || b.pendingPoints - a.pendingPoints);
}