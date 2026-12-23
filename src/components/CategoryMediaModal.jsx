import React, { useState } from 'react';
import { CloseIcon } from './Icons';

function compressCategoryThumb(file, maxSize = 240, quality = 0.7) {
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
  categoriesList = [],
  subCategoriesList = [],
  products = [],
  onSave,
  onClose,
  showToast,
}) {
  const [tab, setTab] = useState('main'); // 'main' | 'sub'
  const [cats, setCats] = useState(() =>
    categoriesList.map((c) => ({ ...c, originalName: c.name }))
  );
  const [subs, setSubs] = useState(() =>
    subCategoriesList.map((s) => ({ ...s, originalName: s.name }))
  );

  const [newCatName, setNewCatName] = useState('');
  const [selectedParent, setSelectedParent] = useState(
    categoriesList[0]?.name || 'Paints'
  );
  const [newSubName, setNewSubName] = useState('');
  const [newSubLabel, setNewSubLabel] = useState('');

  const [saving, setSaving] = useState(false);

  const handleAddCategory = () => {
    const clean = newCatName.trim();
    if (!clean) {
      showToast('Enter a category name.');
      return;
    }
    if (cats.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
      showToast('This category already exists.');
      return;
    }
    setCats((prev) => [
      ...prev,
      {
        id: `cat-${Date.now()}`,
        name: clean,
        imageUrl: '',
        originalName: '',
      },
    ]);
    if (!selectedParent) {
      setSelectedParent(clean);
    }
    setNewCatName('');
  };

  const handleRenameCategoryInput = (catId, nextName) => {
    const target = cats.find((x) => x.id === catId);
    const prevName = target?.name;
    setCats((prev) =>
      prev.map((x) => (x.id === catId ? { ...x, name: nextName } : x))
    );
    if (prevName !== undefined && prevName !== nextName) {
      setSubs((prev) =>
        prev.map((s) =>
          s.parentCategory === prevName ? { ...s, parentCategory: nextName } : s
        )
      );
      if (selectedParent === prevName) {
        setSelectedParent(nextName);
      }
    }
  };

  const handleDeleteCategory = (cat) => {
    if (cats.length <= 1) {
      showToast('At least one category must remain in the store.');
      return;
    }
    const usedCount = products.filter(
      (p) => p.category === cat.originalName || p.category === cat.name
    ).length;
    const msg =
      usedCount > 0
        ? `"${cat.name}" currently has ${usedCount} product(s). Deleting it will hide those products from category tiles until reassigned. Continue?`
        : `Delete category "${cat.name}"?`;
    if (!window.confirm(msg)) return;

    const remainingCats = cats.filter((c) => c.id !== cat.id);
    setCats(remainingCats);
    setSubs((prev) =>
      prev.filter(
        (s) => s.parentCategory !== cat.name && s.parentCategory !== cat.originalName
      )
    );
    if (selectedParent === cat.name || selectedParent === cat.originalName) {
      setSelectedParent(remainingCats[0]?.name || '');
    }
  };

  const handleAddSubCategory = () => {
    if (!selectedParent) {
      showToast('Select or add a main category first.');
      return;
    }
    const cleanName = newSubName.trim();
    const cleanLabel = newSubLabel.trim() || cleanName;
    if (!cleanName) {
      showToast('Enter a sub-category name.');
      return;
    }
    if (
      subs.some(
        (s) =>
          s.parentCategory === selectedParent &&
          s.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      showToast('This sub-category already exists under ' + selectedParent);
      return;
    }
    setSubs((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}`,
        name: cleanName,
        label: cleanLabel,
        parentCategory: selectedParent,
        imageUrl: '',
        originalName: '',
      },
    ]);
    setNewSubName('');
    setNewSubLabel('');
  };

  const handleDeleteSubCategory = (sub) => {
    if (!window.confirm(`Delete sub-category "${sub.label || sub.name}"?`)) return;
    setSubs((prev) => prev.filter((s) => s.id !== sub.id));
  };

  const handleUpload = async (type, id, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a JPG, PNG, or WEBP image.');
      return;
    }
    try {
      const dataUrl = await compressCategoryThumb(file);
      if (type === 'main') {
        setCats((prev) => prev.map((c) => (c.id === id ? { ...c, imageUrl: dataUrl } : c)));
      } else {
        setSubs((prev) => prev.map((s) => (s.id === id ? { ...s, imageUrl: dataUrl } : s)));
      }
    } catch (err) {
      showToast(err.message || 'Could not process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveAll = async () => {
    if (cats.length === 0) {
      showToast('Please keep at least one category.');
      return;
    }
    const invalidCat = cats.some((c) => !c.name.trim());
    const invalidSub = subs.some((s) => !s.name.trim());
    if (invalidCat || invalidSub) {
      showToast('Category and sub-category names cannot be empty.');
      return;
    }

    const categoryRenames = [];
    const cleanCats = cats.map((c) => {
      const trimmed = c.name.trim();
      if (c.originalName && c.originalName !== trimmed) {
        categoryRenames.push({ oldName: c.originalName, newName: trimmed });
      }
      return { id: c.id, name: trimmed, imageUrl: c.imageUrl || '' };
    });

    const subCategoryRenames = [];
    const cleanSubs = subs.map((s) => {
      const trimmedName = s.name.trim();
      const trimmedLabel = (s.label || trimmedName).trim();
      const finalParent = String(s.parentCategory || '').trim();
      if (s.originalName && s.originalName !== trimmedName) {
        subCategoryRenames.push({
          parentCategory: finalParent,
          oldName: s.originalName,
          newName: trimmedName,
        });
      }
      return {
        id: s.id,
        name: trimmedName,
        label: trimmedLabel,
        parentCategory: finalParent,
        imageUrl: s.imageUrl || '',
      };
    });

    setSaving(true);
    try {
      await onSave({
        categoryList: cleanCats,
        subCategoryList: cleanSubs,
        categoryRenames,
        subCategoryRenames,
      });
      onClose();
    } catch (err) {
      showToast(err.message || 'Could not save categories.');
    } finally {
      setSaving(false);
    }
  };

  const activeParent = cats.some((c) => c.name === selectedParent)
    ? selectedParent
    : cats[0]?.name || '';
  const visibleSubs = subs.filter((s) => s.parentCategory === activeParent);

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
          maxWidth: '820px',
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
            <h2 style={{ fontSize: '1.2rem' }}>Manage Categories, Sub-Categories &amp; Images</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Add, rename, delete, or upload photos for any category or sub-category
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'main' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('main')}
          >
            Main Categories ({cats.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'sub' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              if (!cats.some((c) => c.name === selectedParent)) {
                setSelectedParent(cats[0]?.name || '');
              }
              setTab('sub');
            }}
          >
            Sub-Categories ({subs.length})
          </button>
        </div>

        {tab === 'main' && (
          <>
            <div
              style={{
                display: 'flex',
                gap: '8px',
                marginBottom: '14px',
                background: 'var(--surface)',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid var(--border)',
              }}
            >
              <input
                className="input-control"
                placeholder="New Main Category name (e.g. Sanitary & Bath Fittings)..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ whiteSpace: 'nowrap' }}
                onClick={handleAddCategory}
              >
                + Add Category
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
              {cats.map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    background: '#ffffff',
                  }}
                >
                  <div
                    style={{
                      width: '50px',
                      height: '50px',
                      borderRadius: '8px',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    {c.imageUrl ? (
                      <img
                        src={c.imageUrl}
                        alt={c.name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-light)' }}>No img</span>
                    )}
                  </div>

                  <input
                    className="input-control"
                    style={{ flex: '1 1 180px', fontWeight: 600 }}
                    value={c.name}
                    onChange={(e) => handleRenameCategoryInput(c.id, e.target.value)}
                  />

                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUpload('main', c.id, e)}
                    style={{ fontSize: '0.78rem', maxWidth: '180px' }}
                  />

                  <input
                    className="input-control"
                    style={{ maxWidth: '160px', padding: '5px 8px', fontSize: '0.78rem' }}
                    placeholder="Or image URL"
                    value={(c.imageUrl || '').startsWith('data:') ? '' : c.imageUrl || ''}
                    onChange={(e) =>
                      setCats((prev) =>
                        prev.map((x) => (x.id === c.id ? { ...x, imageUrl: e.target.value } : x))
                      )
                    }
                  />

                  {c.imageUrl && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setCats((prev) =>
                          prev.map((x) => (x.id === c.id ? { ...x, imageUrl: '' } : x))
                        )
                      }
                    >
                      Clear Img
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteCategory(c)}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'sub' && (
          <>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                alignItems: 'center',
                marginBottom: '14px',
                background: 'var(--surface)',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid var(--border)',
              }}
            >
              <label style={{ fontSize: '0.84rem', fontWeight: 700 }}>Parent Category:</label>
              <select
                className="select-control"
                value={activeParent}
                onChange={(e) => setSelectedParent(e.target.value)}
              >
                {cats.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <input
                className="input-control"
                style={{ flex: '1 1 160px' }}
                placeholder="Sub-category name (e.g. Primers)"
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
              />
              <input
                className="input-control"
                style={{ flex: '1 1 160px' }}
                placeholder="Display title (optional)"
                value={newSubLabel}
                onChange={(e) => setNewSubLabel(e.target.value)}
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={handleAddSubCategory}>
                + Add Sub-Category
              </button>
            </div>

            {visibleSubs.length === 0 ? (
              <div className="card-box" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', marginBottom: '16px' }}>
                No sub-categories under <strong>{activeParent}</strong> yet. Add one above!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                {visibleSubs.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      background: '#ffffff',
                    }}
                  >
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '8px',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        display: 'grid',
                        placeItems: 'center',
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      {s.imageUrl ? (
                        <img
                          src={s.imageUrl}
                          alt={s.label || s.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-light)' }}>No img</span>
                      )}
                    </div>

                    <input
                      className="input-control"
                      style={{ flex: '1 1 130px', fontWeight: 600 }}
                      placeholder="Key name"
                      value={s.name}
                      onChange={(e) =>
                        setSubs((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                    />

                    <input
                      className="input-control"
                      style={{ flex: '1 1 150px' }}
                      placeholder="Display label"
                      value={s.label || ''}
                      onChange={(e) =>
                        setSubs((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                    />

                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUpload('sub', s.id, e)}
                      style={{ fontSize: '0.76rem', maxWidth: '175px' }}
                    />

                    <input
                      className="input-control"
                      style={{ maxWidth: '140px', padding: '5px 8px', fontSize: '0.76rem' }}
                      placeholder="Or URL"
                      value={(s.imageUrl || '').startsWith('data:') ? '' : s.imageUrl || ''}
                      onChange={(e) =>
                        setSubs((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, imageUrl: e.target.value } : x))
                        )
                      }
                    />

                    {s.imageUrl && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setSubs((prev) =>
                            prev.map((x) => (x.id === s.id ? { ...x, imageUrl: '' } : x))
                          )
                        }
                      >
                        Clear Img
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteSubCategory(s)}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSaveAll}>
            {saving ? 'Saving to Cloud...' : 'Save All Categories & Images'}
          </button>
        </div>
      </div>
    </div>
  );
}