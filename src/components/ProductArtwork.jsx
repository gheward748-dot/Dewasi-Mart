import React from 'react';

const PALETTES = {
  Paints: { bg: '#ecfdf3', accent: '#15803d', dark: '#14532d' },
  'Plumbing and pipes': { bg: '#eff6ff', accent: '#1d4ed8', dark: '#1e3a8a' },
  'Hardware and tools': { bg: '#f8fafc', accent: '#334155', dark: '#0f172a' },
  'Electrical accessories': { bg: '#fffbeb', accent: '#d97706', dark: '#78350f' },
  'Water tanks': { bg: '#f0f9ff', accent: '#0369a1', dark: '#0c4a6e' },
  'Household essentials': { bg: '#f5f3ff', accent: '#6d28d9', dark: '#4c1d95' },
  'Agriculture and irrigation': { bg: '#f0fdf4', accent: '#166534', dark: '#052e16' },
};

export default function ProductArtwork({ product, size = 112 }) {
  if (product.imageUrl) {
    return (
      <img
        src={product.imageUrl}
        alt={product.name}
        style={{
          maxWidth: '100%',
          maxHeight: size > 150 ? '290px' : '100%',
          objectFit: 'contain',
          borderRadius: '8px',
        }}
      />
    );
  }

  const theme = PALETTES[product.category] || PALETTES.Paints;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
    >
      <rect x="8" y="8" width="104" height="104" rx="22" fill={theme.bg} />
      {product.category === 'Paints' && (
        <>
          <rect x="34" y="34" width="52" height="58" rx="6" fill="#ffffff" stroke={theme.dark} strokeWidth="3" />
          <rect x="30" y="28" width="60" height="10" rx="4" fill={theme.accent} />
          <path d="M44 52h32v18H44z" fill={theme.bg} stroke={theme.accent} strokeWidth="2" />
          <path d="M46 28c0-9 28-9 28 0" stroke={theme.dark} strokeWidth="2.5" />
        </>
      )}
      {product.category === 'Plumbing and pipes' && (
        <>
          <path d="M26 42h44a14 14 0 0 1 14 14v34" stroke={theme.accent} strokeWidth="14" strokeLinecap="round" />
          <path d="M26 42h44a14 14 0 0 1 14 14v34" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.35" />
          <rect x="20" y="32" width="12" height="20" rx="3" fill={theme.dark} />
          <rect x="74" y="80" width="20" height="12" rx="3" fill={theme.dark} />
        </>
      )}
      {product.category === 'Hardware and tools' && (
        <>
          <path d="M40 86 76 50" stroke={theme.dark} strokeWidth="9" strokeLinecap="round" />
          <path d="M68 32c8-6 18-4 22 4l-10 8 4 6-10 8-12-12 6-14Z" fill={theme.accent} />
          <circle cx="40" cy="86" r="6" fill={theme.accent} />
        </>
      )}
      {product.category === 'Electrical accessories' && (
        <>
          <rect x="32" y="26" width="56" height="68" rx="8" fill="#ffffff" stroke={theme.dark} strokeWidth="3" />
          <rect x="44" y="40" width="32" height="18" rx="3" fill={theme.bg} stroke={theme.accent} strokeWidth="2" />
          <circle cx="52" cy="74" r="4" fill={theme.dark} />
          <circle cx="68" cy="74" r="4" fill={theme.dark} />
          <path d="M60 44v10" stroke={theme.accent} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {product.category === 'Water tanks' && (
        <>
          <rect x="34" y="34" width="52" height="58" rx="10" fill={theme.accent} stroke={theme.dark} strokeWidth="3" />
          <rect x="48" y="24" width="24" height="10" rx="3" fill={theme.dark} />
          <path d="M35 52h50M35 66h50M35 80h50" stroke="#ffffff" strokeWidth="2.5" opacity="0.55" />
        </>
      )}
      {product.category === 'Household essentials' && (
        <>
          <path d="M36 42h48l-6 48H42L36 42Z" fill="#ffffff" stroke={theme.dark} strokeWidth="3" />
          <rect x="32" y="36" width="56" height="8" rx="4" fill={theme.accent} />
          <path d="M42 36c0-10 36-10 36 0" stroke={theme.dark} strokeWidth="2.5" />
        </>
      )}
      {product.category === 'Agriculture and irrigation' && (
        <>
          <circle cx="60" cy="62" r="28" fill="none" stroke={theme.dark} strokeWidth="8" />
          <circle cx="60" cy="62" r="18" fill="none" stroke={theme.accent} strokeWidth="5" />
          <path d="M60 44c0 10-8 14-8 20a8 8 0 0 0 16 0c0-6-8-10-8-20Z" fill={theme.accent} />
        </>
      )}
    </svg>
  );
}