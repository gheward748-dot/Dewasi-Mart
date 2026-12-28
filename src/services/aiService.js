const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

function cleanMimeType(mime = 'audio/webm') {
  return String(mime).split(';')[0].trim() || 'audio/webm';
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file/audio data.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.readAsDataURL(blob);
  });
}

export function compressBillImage(file, maxSize = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, mimeType: 'image/jpeg' });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildCompactCatalog(products = []) {
  const lines = [];
  products.slice(0, 1200).forEach((p) => {
    const variants = Array.isArray(p.variants)
      ? p.variants.filter((v) => v && v.unit)
      : [];
    if (variants.length > 0) {
      variants.forEach((v) => {
        const brandTag = v.brand ? `${v.brand} ` : '';
        lines.push(
          `[${p.id}|${v.id}] ${p.name} | Size: ${brandTag}${v.unit} | Cat: ${p.category} | Sell: ${v.price} | Cost: ${v.purchasePrice || p.purchasePrice || 0}`
        );
      });
    } else {
      lines.push(
        `[${p.id}|] ${p.name} | Size: ${p.unit || '1 Piece'} | Cat: ${p.category} | Sell: ${p.price} | Cost: ${p.purchasePrice || 0}`
      );
    }
  });
  return lines.join('\n');
}

function buildProductSummaryForMatching(products = []) {
  return products
    .slice(0, 1000)
    .map(
      (p) =>
        `[${p.id}] ${p.name} | Cat: ${p.category}${p.subCategory ? ` (${p.subCategory})` : ''}`
    )
    .join('\n');
}

function extractJsonText(rawText = '') {
  const trimmed = String(rawText).trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(jsonStr);
}

async function callGemini(apiKey, parts, temperature = 0.1) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Gemini API key is not configured. Open "AI Settings" to add your key.');
  }

  let lastErrorMsg = 'Gemini API request failed.';

  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature,
          responseMimeType: 'application/json',
        },
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('AI returned an empty response. Please try again.');
      }
      return extractJsonText(text);
    }

    lastErrorMsg = data?.error?.message || `Gemini API error (${res.status})`;
    const isModelUnavailable =
      res.status === 404 ||
      /no longer available|not found|not supported for generateContent/i.test(lastErrorMsg);

    if (!isModelUnavailable) {
      throw new Error(lastErrorMsg);
    }
  }

  throw new Error(lastErrorMsg);
}

export const aiService = {
  async testApiKey(apiKey) {
    return callGemini(apiKey, [
      { text: 'Reply with JSON: {"ok": true, "message": "Dewasi Mart AI ready"}' },
    ]);
  },

  async parseVoiceItems({ apiKey, audioBlob, textPrompt, products, mode = 'pos' }) {
    const catalogText = buildCompactCatalog(products);
    const contextDesc =
      mode === 'purchase'
        ? 'stock purchase from a supplier'
        : 'counter sale bill at a hardware, paint, and plumbing shop in Rajasthan, India';

    const prompt = `You are an AI billing & inventory assistant for "DEWASI MART" (a hardware, paints, plumbing pipes, electrical, and home supply shop in Jojawar, India).
The shopkeeper is speaking in Hindi, Hinglish, Marwari-accented Hindi, or English for a ${contextDesc}.
Common Hindi/Hinglish hardware terms:
- "ek/do/teen/char/paanch/das/bees" = 1, 2, 3, 4, 5, 10, 20
- "aadha inch / half inch" = 1/2"
- "pauna inch / 3/4 inch" = 3/4"
- "ek inch" = 1", "sawa inch" = 1 1/4", "dedh inch" = 1 1/2", "do inch" = 2"
- "dabba / balti / litre / L / ltr" = Ltr (e.g. 1 Ltr, 4 Ltr, 10 Ltr, 20 Ltr)
- "nag / piece / pcs" = 1 Piece

CATALOG FORMAT: [productId|variantId] Name | Size | Cat | Sell | Cost
${catalogText || '(Catalog is empty)'}

TASK:
1. Transcribe what the shopkeeper said.
2. Extract every item and its quantity.
3. Match each spoken item to the closest [productId|variantId] in the catalog above when possible (pay attention to brand names like Ashirvad, Astral, Prince, Supreme if mentioned). Use null if it is not in the catalog.
4. If the shopkeeper explicitly spoke a rate/price (e.g. "500 wala" or "rate 120"), include "rate" as a number, otherwise null.

Return ONLY valid JSON in this exact shape:
{
  "transcript": "what was spoken",
  "items": [
    {
      "productId": "exact id or null",
      "variantId": "exact variantId or null",
      "spokenName": "clean item name",
      "unit": "size or unit e.g. 20 Ltr, 1/2\\", 1 Piece",
      "quantity": 1,
      "rate": null
    }
  ]
}`;

    const parts = [{ text: prompt }];
    if (audioBlob) {
      const base64 = await blobToBase64(audioBlob);
      parts.push({
        inline_data: {
          mime_type: cleanMimeType(audioBlob.type),
          data: base64,
        },
      });
    } else if (textPrompt) {
      parts.push({ text: `Spoken/Typed order text: "${textPrompt}"` });
    }

    return callGemini(apiKey, parts);
  },

  async parseVoiceNewProduct({
    apiKey,
    audioBlob,
    textPrompt,
    categoriesList = [],
    subCategoriesList = [],
  }) {
    const catNames = categoriesList.map((c) => c.name).join(', ');
    const subInfo = subCategoriesList
      .map((s) => `${s.parentCategory} -> ${s.name}`)
      .join(', ');

    const prompt = `You are an AI catalog assistant for "DEWASI MART" (hardware, paints, plumbing, electrical store in India).
The shopkeeper is speaking details of a NEW product to add to the store (in Hindi, Hinglish, or English).

Available Categories: ${catNames}
Available Sub-Categories: ${subInfo || 'None'}

TASK:
Extract product fields from the speech and map category/subCategory to the closest available option.
Return ONLY valid JSON:
{
  "transcript": "what was spoken",
  "name": "Clean Product Name",
  "category": "exact category from Available Categories",
  "subCategory": "exact sub-category name or empty string",
  "unit": "pack or size e.g. 20 Ltr, 1/2\\", 1 Piece",
  "purchasePrice": 0,
  "price": 0,
  "mrp": 0,
  "stock": 0,
  "gstRate": null,
  "description": "short 1-line description"
}`;

    const parts = [{ text: prompt }];
    if (audioBlob) {
      const base64 = await blobToBase64(audioBlob);
      parts.push({
        inline_data: {
          mime_type: cleanMimeType(audioBlob.type),
          data: base64,
        },
      });
    } else if (textPrompt) {
      parts.push({ text: `Product details: "${textPrompt}"` });
    }

    return callGemini(apiKey, parts);
  },

  async parseSupplierInvoice({ apiKey, file, products, categoriesList = [] }) {
    const catalogText = buildCompactCatalog(products);
    const catNames = categoriesList.map((c) => c.name).join(', ');

    const prompt = `You are an expert Indian GST invoice & supplier bill reader for "DEWASI MART" (paints, plumbing, hardware, electrical retail store).
Read the attached supplier invoice/bill image or PDF carefully.

CATALOG FORMAT: [productId|variantId] Name | Size | Cat | Sell | Cost
${catalogText || '(Catalog is empty)'}

Available Categories for new items: ${catNames}

TASK:
1. Extract supplierName, invoiceNo, invoiceDate (YYYY-MM-DD if visible), totalBillAmount (final grand total on bill).
2. Extract EVERY purchased item line from the bill table:
   - Match to [productId|variantId] from catalog if it's the same item, brand & size; otherwise null.
   - Extract "unit" (size/pack like 20 Ltr, 4 Ltr, 1/2", 1 Piece, 1 Kg).
   - Extract "quantity" (number).
   - Extract "costPrice": effective landing purchase rate PER UNIT (after line discount and including GST if GST is charged on the bill, so quantity * costPrice equals the real per-item cost).
   - If not matched in catalog, suggest the closest "suggestedCategory" from Available Categories and a reasonable "suggestedMrp" if printed on the bill.

Return ONLY valid JSON:
{
  "supplierName": "Supplier Name",
  "invoiceNo": "INV-123",
  "invoiceDate": "",
  "totalBillAmount": 0,
  "items": [
    {
      "productId": "exact id or null",
      "variantId": "exact variantId or null",
      "billItemName": "Item name as on supplier bill",
      "unit": "20 Ltr",
      "quantity": 1,
      "costPrice": 0,
      "suggestedCategory": "Paints",
      "suggestedMrp": 0
    }
  ]
}`;

    let base64 = '';
    let mimeType = 'image/jpeg';

    if (file.type === 'application/pdf') {
      base64 = await blobToBase64(file);
      mimeType = 'application/pdf';
    } else if (file.type.startsWith('image/')) {
      const compressed = await compressBillImage(file);
      base64 = compressed.base64;
      mimeType = compressed.mimeType;
    } else {
      throw new Error('Please upload a JPG, PNG, WEBP image or PDF bill.');
    }

    return callGemini(apiKey, [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: base64 } },
    ]);
  },

  async parseBrandPriceListPdf({
    apiKey,
    file,
    brandName,
    subCategory = '',
    sectionHint = '',
    products = [],
  }) {
    const existingCatalog = buildProductSummaryForMatching(products);

    const prompt = `You are a plumbing & hardware catalog specialist for "DEWASI MART".
Read the attached Company Price List PDF / Image for brand "${brandName}"${
      subCategory ? ` (target sub-category: "${subCategory}")` : ''
    }${sectionHint ? `. Focus specifically on section: "${sectionHint}"` : ''}.

EXISTING STORE PRODUCTS (reuse their exact productId whenever the PDF item is the same fitting/type so photos & details are shared across brands!):
${existingCatalog || '(No existing products)'}

TASK:
1. Extract EVERY fitting / pipe size row with its MRP / List Price from the price list.
2. Normalize the base fitting name WITHOUT the brand name and WITHOUT size (e.g. "CPVC Elbow 90°", "CPVC Brass Tee", "CPVC Coupler") so sizes like 1/2", 3/4", 1" share the same base fitting name!
3. If that fitting already exists in EXISTING STORE PRODUCTS (even if it currently belongs to another brand like Ashirvad/Astral/Prince), put its exact "matchedProductId"! Otherwise set "matchedProductId": null.
4. Normalize size nicely (e.g., 15mm -> 1/2", 20mm -> 3/4", 25mm -> 1", 32mm -> 1 1/4", 40mm -> 1 1/2", 50mm -> 2", or keep mm if standard).

Return ONLY valid JSON:
{
  "detectedBrand": "${brandName}",
  "items": [
    {
      "matchedProductId": "existing product id or null",
      "fittingName": "CPVC Elbow 90°",
      "unit": "3/4\\"",
      "listPrice": 48
    }
  ]
}`;

    let base64 = '';
    let mimeType = 'image/jpeg';

    if (file.type === 'application/pdf') {
      base64 = await blobToBase64(file);
      mimeType = 'application/pdf';
    } else if (file.type.startsWith('image/')) {
      const compressed = await compressBillImage(file, 1800, 0.88);
      base64 = compressed.base64;
      mimeType = compressed.mimeType;
    } else {
      throw new Error('Please upload a PDF or image price list.');
    }

    return callGemini(apiKey, [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: base64 } },
    ]);
  },
};