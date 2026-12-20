export const CATEGORIES = [
  {
    id: 'paints',
    name: 'Paints',
    shortName: 'Paints',
    description: 'Interior, exterior, waterproofing, enamel & tools',
  },
  {
    id: 'plumbing-and-pipes',
    name: 'Plumbing and pipes',
    shortName: 'Plumbing & Pipes',
    description: 'CPVC, uPVC pipes, brass valves & fittings',
  },
  {
    id: 'hardware-and-tools',
    name: 'Hardware and tools',
    shortName: 'Hardware & Tools',
    description: 'Hand tools, door locks, hinges & fasteners',
  },
  {
    id: 'electrical-accessories',
    name: 'Electrical accessories',
    shortName: 'Electrical',
    description: 'Modular switches, FR wires, LEDs & MCBs',
  },
  {
    id: 'water-tanks',
    name: 'Water tanks',
    shortName: 'Water Tanks',
    description: 'Multi-layer UV-stabilized overhead storage tanks',
  },
  {
    id: 'household-essentials',
    name: 'Household essentials',
    shortName: 'Household',
    description: 'Cleaning tools, buckets, ladders & daily utility',
  },
  {
    id: 'agriculture-and-irrigation',
    name: 'Agriculture and irrigation',
    shortName: 'Agri & Irrigation',
    description: 'HDPE pipes, drip kits, sprayers & pump starters',
  },
];

export const PAINT_SUBCATEGORIES = [
  { id: 'interior', name: 'Interior', label: 'Interior Emulsions' },
  { id: 'exterior', name: 'Exterior', label: 'Exterior Emulsions' },
  { id: 'waterproofing', name: 'Waterproofing', label: 'Waterproofing' },
  { id: 'putty-primer', name: 'Putty & Primer', label: 'Putty & Primer' },
  { id: 'enamel', name: 'Enamel', label: 'Enamel Paints' },
  { id: 'brush-tools', name: 'Brush and tools', label: 'Brush & Tools' },
];

export function inferPaintSubCategory(product) {
  if (!product || product.category !== 'Paints') return '';
  if (product.subCategory) return product.subCategory;
  const text = `${product.name || ''} ${product.description || ''}`.toLowerCase();
  if (/roller|brush|tray|tape|knife|scrap|tool/.test(text)) return 'Brush and tools';
  if (/waterproof|all dry|damp|raincoat|fixit|leak|crack|seal/.test(text)) return 'Waterproofing';
  if (/enamel|gloss|satin|metal|wood|varnish|epoxy/.test(text)) return 'Enamel';
  if (/putty|primer|distemper|uno|base coat/.test(text)) return 'Putty & Primer';
  if (/exterior|weather|apex|outside|ace|ultima/.test(text)) return 'Exterior';
  return 'Interior';
}

export const STORE_CONTACT_PLACEHOLDERS = {
  businessName: 'DEWASI MART',
  region: 'Pali, Rajasthan, India',
  address:
    'Near Post Office Jojawar (Opposite Mahatma Gandhi Government School), Jojawar, Pali, Rajasthan - 306022',
  phone: '8000953578',
  whatsappNumber: '918000953578',
  email: 'dewasimart@gmail.com',
  mapUrl: 'https://maps.app.goo.gl/ih828YSdW9XaAUae8?g_st=ac',
  instagramUrl: 'https://www.instagram.com/dewasimart?fqnt=eGF1bG9wMnN2ZTh0',
  hours: 'Mon - Sun: 8:30 AM - 8:30 PM',
};

export const INITIAL_DEMO_PRODUCTS = [
  {
    id: 'dm-pnt-01',
    sku: 'DM-PNT-101',
    name: 'Apex Shield Exterior Weather Emulsion (White)',
    category: 'Paints',
    subCategory: 'Exterior',
    unit: '20 Litre Bucket',
    price: 3450,
    mrp: 4100,
    stock: 18,
    featured: true,
    bestseller: true,
    badge: 'Best Seller',
    description:
      'High-durability exterior acrylic emulsion formulated for harsh Rajasthan heat and dust.',
    specs: {
      Coverage: '55 - 65 sq.ft per litre (2 coats)',
      Finish: 'Smooth Matte',
    },
  },
  {
    id: 'dm-pnt-02',
    sku: 'DM-PNT-102',
    name: 'Universal Cement Wall Primer (Water-Based)',
    category: 'Paints',
    subCategory: 'Putty & Primer',
    unit: '10 Litre Drum',
    price: 1290,
    mrp: 1550,
    stock: 24,
    featured: false,
    bestseller: true,
    badge: 'Contractor Pick',
    description:
      'Strong adhesion alkali-resistant primer for interior and exterior plaster walls.',
    specs: {
      Base: 'Water Thinnable',
    },
  },
  {
    id: 'dm-pnt-03',
    sku: 'DM-PNT-103',
    name: 'Microfiber Paint Roller 9-Inch + Tray Set',
    category: 'Paints',
    subCategory: 'Brush and tools',
    unit: '1 Set (3 Pieces)',
    price: 265,
    mrp: 340,
    stock: 42,
    featured: false,
    bestseller: false,
    badge: '',
    description:
      'Lint-free microfiber roller sleeve with sturdy GI handle and paint tray.',
    specs: {
      Width: '9 Inches',
    },
  },
];

export const INITIAL_DEMO_ORDERS = [];
