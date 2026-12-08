import React from 'react';
import { CATEGORIES } from '../data/demoData';
import { useStore } from '../context/StoreContext';
import { CategoryIcon, PhoneIcon, ShieldCheckIcon, TruckIcon } from '../components/Icons';
import ProductCard from '../components/ProductCard';

export default function HomePage() {
  const { products, loading, error, loadInitialData, navigate } = useStore();

  const featuredProducts = products.filter((p) => p.featured).slice(0, 4);
  const bestSellers = products.filter((p) => p.bestseller).slice(0, 4);

  const countByCategory = (catName) =>
    products.filter((p) => p.category === catName).length;

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="hero-card">
            <div>
              <div className="hero-eyebrow">Serving Towns &amp; Villages Across Rajasthan</div>
              <h1 className="hero-title">
                Hardware, Paints, Plumbing &amp; Home Essentials — Built for Every Project.
              </h1>
              <p className="hero-desc">
                From weather-proof exterior paints and CPVC plumbing lines to overhead water tanks,
                modular electricals, and farm irrigation — shop genuine supplies at transparent
                INR prices.
              </p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate('catalog', { category: 'All' })}
                >
                  Shop All Products
                </button>
                <a href="#categories-section" className="btn btn-secondary">
                  Browse Categories
                </a>
              </div>

              <div className="hero-metrics">
                <div className="metric-item">
                  <strong>7 Core Depts</strong>
                  <span>Home to Farm Needs</span>
                </div>
                <div className="metric-item">
                  <strong>COD + WhatsApp</strong>
                  <span>Easy Village Ordering</span>
                </div>
                <div className="metric-item">
                  <strong>INR Pricing</strong>
                  <span>Transparent Store Rates</span>
                </div>
              </div>
            </div>

            <div className="hero-visual">
              <button
                type="button"
                className="hero-tile"
                onClick={() => navigate('catalog', { category: 'Paints' })}
              >
                <span className="hero-tile-badge">Paints</span>
                <h4>Exterior &amp; Primers</h4>
                <p>Heat-resistant wall emulsions &amp; painting tools</p>
              </button>
              <button
                type="button"
                className="hero-tile"
                onClick={() => navigate('catalog', { category: 'Plumbing and pipes' })}
              >
                <span className="hero-tile-badge">Plumbing</span>
                <h4>CPVC &amp; Brass Valves</h4>
                <p>Leak-proof pipes, elbows &amp; fittings</p>
              </button>
              <button
                type="button"
                className="hero-tile"
                onClick={() => navigate('catalog', { category: 'Water tanks' })}
              >
                <span className="hero-tile-badge">Storage</span>
                <h4>4-Layer Water Tanks</h4>
                <p>UV insulated 500L &amp; 1000L overhead tanks</p>
              </button>
              <button
                type="button"
                className="hero-tile"
                onClick={() => navigate('catalog', { category: 'Agriculture and irrigation' })}
              >
                <span className="hero-tile-badge">Agri</span>
                <h4>HDPE &amp; Drip Kits</h4>
                <p>Borewell delivery pipes &amp; field sprayers</p>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="categories-section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Shop by Category</h2>
              <p className="section-sub">Explore all 7 retail departments at Dewasi Mart</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('catalog', { category: 'All' })}
            >
              View Full Catalog
            </button>
          </div>

          <div className="category-grid">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="category-card"
                onClick={() => navigate('catalog', { category: cat.name })}
              >
                <div className="category-icon-box">
                  <CategoryIcon category={cat.name} size={22} />
                </div>
                <div className="category-card-title">{cat.name}</div>
                <div className="category-card-count">{countByCategory(cat.name)} items</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <section className="container" style={{ marginBottom: '24px' }}>
          <div className="alert alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadInitialData}>
              Retry
            </button>
          </div>
        </section>
      )}

      <section className="section section-muted">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Featured Supplies</h2>
              <p className="section-sub">Top hardware, paint &amp; plumbing picks</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('catalog', { category: 'All' })}
            >
              See All
            </button>
          </div>

          {loading ? (
            <div className="skeleton-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton-card" />
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Special Store Offers</h2>
              <p className="section-sub">Bundled value for contractors, homeowners &amp; farmers</p>
            </div>
          </div>

          <div className="offers-grid">
            <div className="offer-card highlight">
              <div>
                <span className="offer-tag">FREE DELIVERY OFFER</span>
                <h3 style={{ marginTop: '12px', fontSize: '1.2rem' }}>
                  Free Local Dispatch Above ₹1,999
                </h3>
                <p style={{ marginTop: '8px', fontSize: '0.88rem' }}>
                  Combine paints, pipes, and household essentials into a single cart and save the
                  ₹99 delivery fee.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => navigate('catalog', { category: 'All' })}
              >
                Build Your Cart
              </button>
            </div>

            <div className="offer-card">
              <div>
                <span className="offer-tag">HOME RENOVATION</span>
                <h3 style={{ marginTop: '12px', fontSize: '1.15rem' }}>
                  Paint + Primer Value Range
                </h3>
                <p style={{ marginTop: '8px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  Great value across exterior weather emulsions, primers, and roller kits.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => navigate('catalog', { category: 'Paints' })}
              >
                Shop Paints
              </button>
            </div>

            <div className="offer-card">
              <div>
                <span className="offer-tag">FARM &amp; BOREWELL</span>
                <h3 style={{ marginTop: '12px', fontSize: '1.15rem' }}>
                  Irrigation &amp; Tank Essentials
                </h3>
                <p style={{ marginTop: '8px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  Order HDPE delivery coils, drip kits, and multi-layer storage tanks via Cash on
                  Delivery or WhatsApp.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => navigate('catalog', { category: 'Agriculture and irrigation' })}
              >
                Explore Agri Gear
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-muted">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Best Sellers</h2>
              <p className="section-sub">Fast-moving daily essentials ordered across Rajasthan</p>
            </div>
          </div>

          {loading ? (
            <div className="skeleton-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton-card" />
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Why Shop With Dewasi Mart</h2>
              <p className="section-sub">Designed around real Indian town &amp; village retail needs</p>
            </div>
          </div>

          <div className="trust-grid">
            <div className="trust-card">
              <div className="trust-icon">
                <ShieldCheckIcon />
              </div>
              <h3>Verified Retail Quality</h3>
              <p>Carefully stocked paints, ISI-grade pipes, pure copper wires &amp; durable hardware.</p>
            </div>
            <div className="trust-card">
              <div className="trust-icon">
                <TruckIcon />
              </div>
              <h3>Village &amp; Town Reach</h3>
              <p>Checkout built specifically for village names, local landmarks &amp; PIN codes.</p>
            </div>
            <div className="trust-card">
              <div className="trust-icon">
                <PhoneIcon />
              </div>
              <h3>COD &amp; WhatsApp Desk</h3>
              <p>Pay Cash on Delivery or send your itemized order slip directly on WhatsApp.</p>
            </div>
            <div className="trust-card">
              <div className="trust-icon">
                <CategoryIcon category="Hardware and tools" size={20} />
              </div>
              <h3>One-Stop Hardware Mart</h3>
              <p>Save trips by ordering electricals, plumbing, tanks &amp; household items together.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}