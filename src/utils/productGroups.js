const PACK_SUFFIX_RE =
  /[\s,\-(]+(\d+(?:\.\d+)?\s*(?:ltrs?|litres?|liters?|ml|l|kgs?|grams?|gm|g|pcs?|pieces?|nos?|mtrs?|meters?|m|ft|feet|inch|inches|mm))\b\s*\)?$/i;

export function extractPackInfo(name = '', fallbackUnit = '') {
  const cleanName = String(name || '').trim();
  const match = cleanName.match(PACK_SUFFIX_RE);
  if (match) {
    const baseName = cleanName.slice(0, match.index).trim().replace(/[,\-]+$/, '').trim();
    const packLabel = match[1].replace(/\s+/g, ' ').trim();
    if (baseName.length >= 3) {
      return { baseName, packLabel };
    }
  }
  return {
    baseName: cleanName,
    packLabel: String(fallbackUnit || '').trim() || 'Standard',
  };
}

function parseNumericSize(label = '') {
  const m = String(label).match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

export function groupCatalogProducts(products = []) {
  const result = [];
  const autoGroupMap = new Map();

  products.forEach((product) => {
    const explicitVariants = Array.isArray(product.variants)
      ? product.variants.filter((v) => v && v.unit && Number(v.price) > 0)
      : [];

    if (explicitVariants.length > 0) {
      const sorted = [...explicitVariants].sort((a, b) => Number(a.price) - Number(b.price));
      const primary = sorted[0];
      const options = sorted.map((v) => {
        const brand = String(v.brand || product.brand || '').trim();
        const displayLabel = brand ? `${brand} • ${v.unit}` : v.unit;
        return {
          optionKey: `${product.id}__${v.id}`,
          productId: product.id,
          variantId: v.id,
          brand,
          label: v.unit,
          displayLabel,
          price: Number(v.price),
          mrp: Number(v.mrp) || Number(v.price),
          product: {
            ...product,
            price: Number(v.price),
            mrp: Number(v.mrp) || Number(v.price),
            unit: displayLabel,
          },
        };
      });

      const brands = Array.from(new Set(options.map((o) => o.brand).filter(Boolean)));
      const sizes = Array.from(new Set(options.map((o) => o.label).filter(Boolean)));

      result.push({
        groupKey: `var-${product.id}`,
        baseName: product.name,
        brands,
        sizes,
        primaryProduct: {
          ...product,
          price: Number(primary.price),
          mrp: Number(primary.mrp) || Number(primary.price),
          unit: primary.brand ? `${primary.brand} • ${primary.unit}` : primary.unit,
        },
        options,
      });
      return;
    }

    const { baseName, packLabel } = extractPackInfo(product.name, product.unit);
    const key = `${(product.category || '').toLowerCase()}::${(
      product.subCategory || ''
    ).toLowerCase()}::${baseName.toLowerCase()}`;

    if (!autoGroupMap.has(key)) {
      const entry = {
        groupKey: `grp-${product.id}`,
        baseName,
        rawProducts: [],
      };
      autoGroupMap.set(key, entry);
      result.push(entry);
    }
    autoGroupMap.get(key).rawProducts.push({ product, packLabel });
  });

  return result.map((item) => {
    if (!item.rawProducts) return item;

    const sorted = [...item.rawProducts].sort((a, b) => {
      const priceDiff = Number(a.product.price) - Number(b.product.price);
      if (priceDiff !== 0) return priceDiff;
      return parseNumericSize(a.packLabel) - parseNumericSize(b.packLabel);
    });

    const primaryWithImg = sorted.find((x) => x.product.imageUrl)?.product || sorted[0].product;
    const lowestPriced = sorted[0].product;

    if (sorted.length === 1) {
      const brand = String(lowestPriced.brand || '').trim();
      const label = lowestPriced.unit || sorted[0].packLabel;
      return {
        groupKey: item.groupKey,
        baseName: lowestPriced.name,
        brands: brand ? [brand] : [],
        sizes: [label],
        primaryProduct: lowestPriced,
        options: [
          {
            optionKey: lowestPriced.id,
            productId: lowestPriced.id,
            variantId: null,
            brand,
            label,
            displayLabel: brand ? `${brand} • ${label}` : label,
            price: Number(lowestPriced.price),
            mrp: Number(lowestPriced.mrp) || Number(lowestPriced.price),
            product: lowestPriced,
          },
        ],
      };
    }

    const options = sorted.map(({ product, packLabel }) => {
      const brand = String(product.brand || '').trim();
      const label = packLabel || product.unit;
      return {
        optionKey: product.id,
        productId: product.id,
        variantId: null,
        brand,
        label,
        displayLabel: brand ? `${brand} • ${label}` : label,
        price: Number(product.price),
        mrp: Number(product.mrp) || Number(product.price),
        product,
      };
    });

    const brands = Array.from(new Set(options.map((o) => o.brand).filter(Boolean)));
    const sizes = Array.from(new Set(options.map((o) => o.label).filter(Boolean)));

    return {
      groupKey: item.groupKey,
      baseName: item.baseName,
      brands,
      sizes,
      primaryProduct: {
        ...lowestPriced,
        name: item.baseName,
        imageUrl: lowestPriced.imageUrl || primaryWithImg.imageUrl || '',
      },
      options,
    };
  });
}