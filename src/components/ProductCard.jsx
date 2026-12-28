import React from 'react';
import { formatINR, useStore } from '../context/StoreContext';
import ProductArtwork from './ProductArtwork';

export default function ProductCard({ product, group, onOpenOptions }) {
  const { cart, addToCart, updateCartQty, navigate } = useStore();

  const resolvedGroup = group || {
    groupKey: product.id,
    baseName: product.name,
    brands: product.brand ? [product.brand] : [],
    sizes: [product.unit],
    primaryProduct: product,
    options: [
      {
        optionKey: product.id,
        productId: product.id,
        variantId: null,
        brand: product.brand || '',
        label: product.unit,
        displayLabel: product.brand ? `${product.brand} • ${product.unit}` : product.unit,
        price: Number(product.price),
        mrp: Number(product.mrp) || Number(product.price),
        product,
      },
    ],
  };

  const { baseName, primaryProduct, options, brands = [], sizes = [] } = resolvedGroup;
  const hasMultipleOptions = options.length > 1;
  const hasMultipleBrands = brands.length > 1;
  const singleOpt = options[0];

  const singleCartEntry = !hasMultipleOptions
    ? cart.find(
        (i) =>
          i.productId === singleOpt.productId &&
          (i.variantId || null) === (singleOpt.variantId || null)
      )
    : null;

  const groupTotalInCart = hasMultipleOptions
    ? options.reduce((sum, opt) => {
        const found = cart.find(
          (i) =>
            i.productId === opt.productId &&
            (i.variantId || null) === (opt.variantId || null)
        );
        return sum + (found ? found.quantity : 0);
      }, 0)
    : 0;

  const bestDiscountPct = options.reduce((best, opt) => {
    if (opt.mrp > opt.price) {
      const pct = Math.round(((opt.mrp - opt.price) / opt.mrp) * 100);
      return Math.max(best, pct);
    }
    return best;
  }, 0);

  const openDetail = () =>
    navigate('product', { productId: singleOpt.productId });

  const handleOptionsClick = () => {
    if (onOpenOptions) {
      onOpenOptions(resolvedGroup);
    } else {
      openDetail();
    }
  };

  const optionPreviewText = hasMultipleBrands
    ? `${brands.slice(0, 3).join(' • ')}${brands.length > 3 ? ` +${brands.length - 3}` : ''}`
    : hasMultipleOptions
    ? (sizes.length > 0 ? sizes : options.map((o) => o.label)).slice(0, 4).join(' • ')
    : singleOpt.displayLabel || singleOpt.label;

  return (
    <article className="product-card">
      <div className="product-thumb" onClick={openDetail}>
        {bestDiscountPct > 0 && (
          <span className="product-discount-tag">
            Save {bestDiscountPct}%
          </span>
        )}
        <ProductArtwork product={primaryProduct} size={114} />
      </div>

      <div className="product-body">
        <div className="product-price-row">
          <span className="price-current">{formatINR(singleOpt.price)}</span>
          {singleOpt.mrp > singleOpt.price && (
            <span className="price-mrp">{formatINR(singleOpt.mrp)}</span>
          )}
        </div>

        <h3 className="product-title" onClick={openDetail}>
          {baseName}
        </h3>

        <p className="product-unit">{optionPreviewText}</p>

        <div className="product-card-footer">
          {hasMultipleOptions ? (
            <button
              type="button"
              className={`btn btn-sm btn-full ${
                groupTotalInCart > 0 ? 'btn-primary' : 'btn-secondary'
              }`}
              style={
                groupTotalInCart === 0
                  ? { borderColor: 'var(--green)', color: 'var(--green-dark)' }
                  : undefined
              }
              onClick={handleOptionsClick}
            >
              {groupTotalInCart > 0
                ? `${groupTotalInCart} in cart • Options`
                : hasMultipleBrands
                ? `${brands.length} Brands • ${options.length} Options ▾`
                : `${options.length} Options ▾`}
            </button>
          ) : singleCartEntry ? (
            <div className="qty-stepper">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() =>
                  updateCartQty(
                    singleOpt.productId,
                    singleCartEntry.quantity - 1,
                    singleOpt.variantId
                  )
                }
              >
                -
              </button>
              <span>{singleCartEntry.quantity} in cart</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() =>
                  updateCartQty(
                    singleOpt.productId,
                    singleCartEntry.quantity + 1,
                    singleOpt.variantId
                  )
                }
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm btn-full"
              onClick={() =>
                addToCart(singleOpt.productId, 1, singleOpt.variantId)
              }
            >
              Add to Cart
            </button>
          )}
        </div>
      </div>
    </article>
  );
}