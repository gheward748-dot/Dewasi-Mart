import React, { useState } from 'react';
import { CATEGORIES, PAINT_SUBCATEGORIES } from '../data/demoData';
import { CloseIcon } from './Icons';

function compressCategoryThumb(file, maxSize = 360, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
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
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function CategoryMediaModal({
  media = { categories: {}, subCategories: {} },
  onSave,
  onClose,
  showToast,
}) {
  const [tab, setTab] = useState('sub'); // 'main' | 'sub'
  const [catImgs, setCatImgs] = useState(() => ({ ...(media.categories || {}) }));
  const [subImgs, setSubImgs] = useState(() => ({ ...(media.subCategories || {}) }));
  const [saving, setSaving] = useState(false);

  const handleUpload = async (group, keyName, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a JPG, PNG, or WEBP image.');
      return;
    }
    try {
      const dataUrl = await compressCategoryThumb(file);
      if (group === 'main') {
        setCatImgs((prev) => ({ ...prev, [keyName]: dataUrl }));
      } else {
        setSubImgs((prev) => ({ ...prev, [keyName]: dataUrl }));
      }
    } catch (err) {
      showToast(err.message || 'Could not process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSave({
        categories: catImgs,
        subCategories: subImgs,
      });
      onClose();
    } catch (err) {
      showToast(err.message || 'Could not save images.');
    } finally {
      setSaving(false);
    }
  };

  const activeList =
    tab === 'main'
      ? CATEGORIES.map((c) => ({ key: c.name, label: c.name }))
      : PAINT_SUBCATEGORIES.map((s) => ({ key: s.name, label: `${s.label} (${s.name})` }));

  const activeMap = tab === 'main' ? catImgs : subImgs;
  const setActiveMap = tab === 'main' ? setCatImgs : setSubImgs;

  return (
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
      onClick={onClose}
    >
      <div
        className="card-box"
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border)',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Category &amp; Sub-Category Images</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Upload clean photos for your homepage category tiles and Paints sidebar
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'sub' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('sub')}
          >
            Paint Sub-Categories (6)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'main' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('main')}
          >
            Main Categories (7)
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
          {activeList.map((item) => {
            const imgVal = activeMap[item.key] || '';
            return (
              <div
                key={item.key}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '10px 12px',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '200px' }}>
                  <div
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '8px',
                      background: '#ffffff',
                      border: '1px solid var(--border)',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    {imgVal ? (
                      <img
                        src={imgVal}
                        alt={item.label}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-light)' }}>No img</span>
                    )}
                  </div>
                  <strong style={{ fontSize: '0.9rem' }}>{item.label}</strong>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', flex: '1 1 260px', justifyContent: 'flex-end' }}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUpload(tab, item.key, e)}
                    style={{ fontSize: '0.78rem', maxWidth: '190px' }}
                  />
                  <input
                    className="input-control"
                    style={{ maxWidth: '180px', padding: '5px 8px', fontSize: '0.78rem' }}
                    placeholder="Or paste image URL"
                    value={imgVal.startsWith('data:') ? '' : imgVal}
                    onChange={(e) =>
                      setActiveMap((prev) => ({ ...prev, [item.key]: e.target.value }))
                    }
                  />
                  {imgVal && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() =>
                        setActiveMap((prev) => {
                          const copy = { ...prev };
                          delete copy[item.key];
                          return copy;
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSaveAll}>
            {saving ? 'Saving to Cloud...' : 'Save All Images to Cloud'}
          </button>
        </div>
      </div>
    </div>
  );
}
