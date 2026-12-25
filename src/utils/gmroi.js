export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function stripInclusiveGst(inclusiveAmount, gstRate) {
  const amt = Number(inclusiveAmount) || 0;
  const rate = Number(gstRate) || 0;
  if (rate <= 0) return amt;
  return amt / (1 + rate / 100);
}

export function toLocalYmd(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function parseLocalDateBounds(startYmd, endYmd) {
  const [sy, sm, sd] = String(startYmd).split('-').map(Number);
  const [ey, em, ed] = String(endYmd).split('-').map(Number);
  const start = new Date(sy, (sm || 1) - 1, sd || 1, 0, 0, 0, 0);
  const end = new Date(ey, (em || 1) - 1, ed || 1, 23, 59, 59, 999);
  const days = Math.max(1, Math.round((end.getTime() - start.getTime() + 1) / 86400000));

  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - days * 86400000 + 1);
  prevStart.setHours(0, 0, 0, 0);

  return {
    start,
    end,
    days,
    prevStart,
    prevEnd,
    prevStartYmd: toLocalYmd(prevStart),
    prevEndYmd: toLocalYmd(prevEnd),
  };
}

function getStockCostFromSnapshot(snapshot, productMap, categoryFilter, productFilter) {
  if (!snapshot || !Array.isArray(snapshot.items)) return null;
  let totalExGst = 0;
  const missing = [];

  for (const row of snapshot.items) {
    const prod = productMap[row.productId];
    const cat = row.category || prod?.category || '';
    if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
    if (productFilter !== 'All' && row.productId !== productFilter) continue;

    const gstRaw = row.gstRate ?? prod?.gstRate;
    const hasGst = gstRaw !== undefined && gstRaw !== null && gstRaw !== '';

    const variants = Array.isArray(row.variants) && row.variants.length > 0 ? row.variants : null;
    if (variants) {
      for (const v of variants) {
        const vQty = Math.max(0, Number(v.stock) || 0);
        if (vQty <= 0) continue;
        const vCost = Number(v.purchasePrice ?? row.purchasePrice ?? prod?.purchasePrice ?? 0);
        if (vCost <= 0 || !hasGst) {
          missing.push({
            id: `${row.productId}__${v.id || v.unit}`,
            name: `${row.name || prod?.name || row.productId} (${v.unit})`,
            missingCost: vCost <= 0,
            missingGst: !hasGst,
          });
          continue;
        }
        totalExGst += stripInclusiveGst(vCost * vQty, Number(gstRaw));
      }
      continue;
    }

    const qty = Math.max(0, Number(row.stock) || 0);
    if (qty <= 0) continue;

    const costIncl = Number(row.purchasePrice ?? prod?.purchasePrice ?? 0);
    if (costIncl <= 0 || !hasGst) {
      missing.push({
        id: row.productId,
        name: row.name || prod?.name || row.productId,
        missingCost: costIncl <= 0,
        missingGst: !hasGst,
      });
      continue;
    }

    totalExGst += stripInclusiveGst(costIncl * qty, Number(gstRaw));
  }

  return { totalExGst, missing };
}

function getLiveInventoryCostExGst(products, categoryFilter, productFilter) {
  let totalExGst = 0;
  const missing = [];

  for (const p of products) {
    if (categoryFilter !== 'All' && p.category !== categoryFilter) continue;
    if (productFilter !== 'All' && p.id !== productFilter) continue;

    const hasGst = p.gstRate !== undefined && p.gstRate !== null && p.gstRate !== '';
    const variants =
      Array.isArray(p.variants) && p.variants.length > 0
        ? p.variants.filter((v) => v && v.unit)
        : null;

    if (variants) {
      for (const v of variants) {
        const vQty = Math.max(0, Number(v.stock) || 0);
        if (vQty <= 0) continue;
        const vCost = Number(v.purchasePrice || p.purchasePrice || 0);
        if (vCost <= 0 || !hasGst) {
          missing.push({
            id: `${p.id}__${v.id || v.unit}`,
            name: `${p.name} (${v.unit})`,
            missingCost: vCost <= 0,
            missingGst: !hasGst,
          });
          continue;
        }
        totalExGst += stripInclusiveGst(vCost * vQty, Number(p.gstRate));
      }
      continue;
    }

    const qty = Math.max(0, Number(p.stock) || 0);
    if (qty <= 0) continue;

    const costIncl = Number(p.purchasePrice) || 0;
    if (costIncl <= 0 || !hasGst) {
      missing.push({
        id: p.id,
        name: p.name,
        missingCost: costIncl <= 0,
        missingGst: !hasGst,
      });
      continue;
    }

    totalExGst += stripInclusiveGst(costIncl * qty, Number(p.gstRate));
  }

  return { totalExGst, missing };
}

function findClosestSnapshot(snapshots = [], targetYmd) {
  if (!snapshots.length) return null;
  const exact = snapshots.find((s) => s.date === targetYmd);
  if (exact) return exact;
  return null;
}

function computePeriodSalesAndMargin({
  orders,
  returns,
  productMap,
  start,
  end,
  categoryFilter,
  productFilter,
}) {
  let netSalesExGst = 0;
  let netCogsExGst = 0;
  let soldUnits = 0;
  let billCount = 0;
  const missingMap = new Map();
  const byCategory = {};
  const byProduct = {};

  const addMissing = (item, prod, missingCost, missingGst) => {
    const key = item.productId || item.name;
    if (!missingMap.has(key)) {
      missingMap.set(key, {
        id: key,
        name: prod?.name || item.name || 'Unknown Item',
        missingCost,
        missingGst,
      });
    } else {
      const prev = missingMap.get(key);
      prev.missingCost = prev.missingCost || missingCost;
      prev.missingGst = prev.missingGst || missingGst;
    }
  };

  for (const o of orders) {
    if (o.status === 'Cancelled') continue;
    const dt = new Date(o.createdAt);
    if (Number.isNaN(dt.getTime()) || dt < start || dt > end) continue;

    const items = o.items || [];
    const itemsSubtotal = items.reduce(
      (sum, i) => sum + Math.max(0, Number(i.price) || 0) * Math.max(0, Number(i.quantity) || 0),
      0
    );
    const orderBillDiscount = Math.max(0, Number(o.discount) || 0);
    let orderMatched = false;

    for (const item of items) {
      const prod = productMap[item.productId];
      const cat = item.category || prod?.category || 'Uncategorized';
      if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
      if (productFilter !== 'All' && item.productId !== productFilter) continue;

      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;

      orderMatched = true;
      soldUnits += qty;

      const lineGrossIncl = Math.max(0, Number(item.price) || 0) * qty;
      const proratedBillDisc =
        itemsSubtotal > 0 ? (lineGrossIncl / itemsSubtotal) * orderBillDiscount : 0;
      const lineNetIncl = Math.max(0, lineGrossIncl - proratedBillDisc);

      const variant =
        item.variantId && Array.isArray(prod?.variants)
          ? prod.variants.find((v) => v.id === item.variantId) || null
          : null;

      const unitCostIncl =
        Number(item.costPrice) > 0
          ? Number(item.costPrice)
          : Number(variant?.purchasePrice || prod?.purchasePrice || 0);
      const gstRaw = item.gstRate ?? prod?.gstRate;
      const hasGst = gstRaw !== undefined && gstRaw !== null && gstRaw !== '';

      if (unitCostIncl <= 0 || !hasGst) {
        addMissing(item, prod, unitCostIncl <= 0, !hasGst);
        if (!byCategory[cat]) {
          byCategory[cat] = { name: cat, salesExGst: 0, cogsExGst: 0, hasMissing: true };
        } else {
          byCategory[cat].hasMissing = true;
        }
        const pKey = item.productId || item.name;
        if (!byProduct[pKey]) {
          byProduct[pKey] = {
            id: pKey,
            name: prod?.name || item.name,
            category: cat,
            salesExGst: 0,
            cogsExGst: 0,
            hasMissing: true,
          };
        } else {
          byProduct[pKey].hasMissing = true;
        }
        continue;
      }

      const gstRate = Number(gstRaw);
      const lineSaleEx = stripInclusiveGst(lineNetIncl, gstRate);
      const lineCostEx = stripInclusiveGst(unitCostIncl * qty, gstRate);

      netSalesExGst += lineSaleEx;
      netCogsExGst += lineCostEx;

      if (!byCategory[cat]) {
        byCategory[cat] = { name: cat, salesExGst: 0, cogsExGst: 0, hasMissing: false };
      }
      byCategory[cat].salesExGst += lineSaleEx;
      byCategory[cat].cogsExGst += lineCostEx;

      const pKey = item.productId || item.name;
      if (!byProduct[pKey]) {
        byProduct[pKey] = {
          id: pKey,
          name: prod?.name || item.name,
          category: cat,
          salesExGst: 0,
          cogsExGst: 0,
          hasMissing: false,
        };
      }
      byProduct[pKey].salesExGst += lineSaleEx;
      byProduct[pKey].cogsExGst += lineCostEx;
    }

    if (orderMatched) billCount += 1;
  }

  for (const r of returns) {
    const dt = new Date(r.createdAt);
    if (Number.isNaN(dt.getTime()) || dt < start || dt > end) continue;

    for (const item of r.items || []) {
      const prod = productMap[item.productId];
      const cat = item.category || prod?.category || 'Uncategorized';
      if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
      if (productFilter !== 'All' && item.productId !== productFilter) continue;

      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;

      const variant =
        item.variantId && Array.isArray(prod?.variants)
          ? prod.variants.find((v) => v.id === item.variantId) || null
          : null;

      const unitCostIncl =
        Number(item.costPrice) > 0
          ? Number(item.costPrice)
          : Number(variant?.purchasePrice || prod?.purchasePrice || 0);
      const gstRaw = item.gstRate ?? prod?.gstRate;
      const hasGst = gstRaw !== undefined && gstRaw !== null && gstRaw !== '';

      if (unitCostIncl <= 0 || !hasGst) {
        addMissing(item, prod, unitCostIncl <= 0, !hasGst);
        continue;
      }

      const gstRate = Number(gstRaw);
      const retSaleEx = stripInclusiveGst(Math.max(0, Number(item.price) || 0) * qty, gstRate);
      const retCostEx = stripInclusiveGst(unitCostIncl * qty, gstRate);

      netSalesExGst = Math.max(0, netSalesExGst - retSaleEx);
      netCogsExGst = Math.max(0, netCogsExGst - retCostEx);

      if (byCategory[cat]) {
        byCategory[cat].salesExGst = Math.max(0, byCategory[cat].salesExGst - retSaleEx);
        byCategory[cat].cogsExGst = Math.max(0, byCategory[cat].cogsExGst - retCostEx);
      }
      const pKey = item.productId || item.name;
      if (byProduct[pKey]) {
        byProduct[pKey].salesExGst = Math.max(0, byProduct[pKey].salesExGst - retSaleEx);
        byProduct[pKey].cogsExGst = Math.max(0, byProduct[pKey].cogsExGst - retCostEx);
      }
    }
  }

  return {
    netSalesExGst,
    netCogsExGst,
    grossMarginExGst: netSalesExGst - netCogsExGst,
    soldUnits,
    billCount,
    missingItems: Array.from(missingMap.values()),
    byCategory,
    byProduct,
  };
}

export function calculateGmroiInsights({
  products = [],
  orders = [],
  returns = [],
  snapshots = [],
  startDate,
  endDate,
  category = 'All',
  productId = 'All',
  todayYmd = toLocalYmd(new Date()),
}) {
  const bounds = parseLocalDateBounds(startDate, endDate);
  const productMap = {};
  products.forEach((p) => {
    productMap[p.id] = p;
  });

  const evaluateWindow = (winStart, winEnd, winStartYmd, winEndYmd) => {
    const salesData = computePeriodSalesAndMargin({
      orders,
      returns,
      productMap,
      start: winStart,
      end: winEnd,
      categoryFilter: category,
      productFilter: productId,
    });

    const openSnap = findClosestSnapshot(snapshots, winStartYmd);
    const closeSnap = findClosestSnapshot(snapshots, winEndYmd);

    let avgInventoryExGst = null;
    let inventoryBasis = 'insufficient';
    let invMissing = [];

    if (openSnap && closeSnap) {
      const openVal = getStockCostFromSnapshot(openSnap, productMap, category, productId);
      const closeVal = getStockCostFromSnapshot(closeSnap, productMap, category, productId);
      invMissing = [...(openVal?.missing || []), ...(closeVal?.missing || [])];
      if (invMissing.length === 0) {
        avgInventoryExGst = (openVal.totalExGst + closeVal.totalExGst) / 2;
        inventoryBasis = 'snapshots';
      }
    } else if (winEndYmd >= todayYmd) {
      const liveVal = getLiveInventoryCostExGst(products, category, productId);
      invMissing = liveVal.missing;
      if (invMissing.length === 0) {
        avgInventoryExGst = liveVal.totalExGst;
        inventoryBasis = 'live_stock';
      }
    } else {
      inventoryBasis = 'no_historical_snapshot';
    }

    const mergedMissing = new Map();
    [...salesData.missingItems, ...invMissing].forEach((m) => {
      if (!mergedMissing.has(m.id)) mergedMissing.set(m.id, { ...m });
      else {
        const cur = mergedMissing.get(m.id);
        cur.missingCost = cur.missingCost || m.missingCost;
        cur.missingGst = cur.missingGst || m.missingGst;
      }
    });

    const hasMissing = mergedMissing.size > 0;
    const hasEnoughSales = salesData.billCount > 0 && salesData.soldUnits > 0;
    const hasValidInventory =
      avgInventoryExGst !== null && avgInventoryExGst > 0 && !hasMissing;

    const validForGmroi = hasEnoughSales && hasValidInventory;

    return {
      valid: validForGmroi,
      inventoryBasis,
      missingItems: Array.from(mergedMissing.values()),
      billCount: salesData.billCount,
      soldUnits: salesData.soldUnits,
      netSalesExGst: hasMissing || !hasEnoughSales ? null : round2(salesData.netSalesExGst),
      netCogsExGst: hasMissing || !hasEnoughSales ? null : round2(salesData.netCogsExGst),
      grossMarginExGst: hasMissing || !hasEnoughSales ? null : round2(salesData.grossMarginExGst),
      avgInventoryExGst: hasValidInventory ? round2(avgInventoryExGst) : null,
      gmroi: validForGmroi ? round2(salesData.grossMarginExGst / avgInventoryExGst) : null,
      grossMarginPct:
        !hasMissing && hasEnoughSales && salesData.netSalesExGst > 0
          ? round2((salesData.grossMarginExGst / salesData.netSalesExGst) * 100)
          : null,
      byCategory: salesData.byCategory,
      byProduct: salesData.byProduct,
    };
  };

  const current = evaluateWindow(bounds.start, bounds.end, startDate, endDate);
  const previous = evaluateWindow(
    bounds.prevStart,
    bounds.prevEnd,
    bounds.prevStartYmd,
    bounds.prevEndYmd
  );

  const categoryBreakdown = [];
  if (
    bounds.end >= new Date(todayYmd + 'T00:00:00') ||
    (findClosestSnapshot(snapshots, startDate) && findClosestSnapshot(snapshots, endDate))
  ) {
    const catNames = new Set([
      ...products.map((p) => p.category).filter(Boolean),
      ...Object.keys(current.byCategory),
    ]);
    catNames.forEach((catName) => {
      if (category !== 'All' && catName !== category) return;
      const catSales = current.byCategory[catName];
      const catInv = getLiveInventoryCostExGst(products, catName, productId);
      const marginEx =
        catSales && !catSales.hasMissing ? catSales.salesExGst - catSales.cogsExGst : null;
      const invEx = catInv.missing.length === 0 ? catInv.totalExGst : null;
      const gmroiVal =
        marginEx !== null && invEx !== null && invEx > 0 ? round2(marginEx / invEx) : null;

      categoryBreakdown.push({
        name: catName,
        salesExGst: catSales && !catSales.hasMissing ? round2(catSales.salesExGst) : null,
        grossMarginExGst: marginEx !== null ? round2(marginEx) : null,
        avgInventoryExGst: invEx !== null ? round2(invEx) : null,
        gmroi: gmroiVal,
      });
    });
  }

  return {
    bounds,
    current,
    previous,
    categoryBreakdown: categoryBreakdown.sort((a, b) => (b.gmroi ?? -999) - (a.gmroi ?? -999)),
  };
}