import React from 'react';
import { STORE_CONTACT_PLACEHOLDERS } from '../data/demoData';
import { useStore } from '../context/StoreContext';

export default function Footer() {
  const { categoriesList, navigate } = useStore();
  const splitIdx = Math.ceil(categoriesList.length / 2);

  return (
    <footer className="footer" id="contact-section">
      <div className="container">
        <div className="footer-grid">
          <div>
            <h4 style={{ fontSize: '1.1rem', letterSpacing: '0.02em' }}>DEWASI MART</h4>
            <p style={{ fontSize: '0.86rem', color: '#aeb9b3', marginBottom: '12px' }}>
              Your trusted retail store in Jojawar (Pali, Rajasthan) for exterior &amp; interior
              paints, plumbing pipes, hardware tools, electrical fittings, water tanks, household
              goods, and irrigation supplies.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <a
                href={STORE_CONTACT_PLACEHOLDERS.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block',
                  fontSize: '0.76rem',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  background: 'rgba(134, 239, 172, 0.14)',
                  color: '#86efac',
                  fontWeight: 600,
                }}
              >
                Open Google Maps &rarr;
              </a>
              <a
                href={STORE_CONTACT_PLACEHOLDERS.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block',
                  fontSize: '0.76rem',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  background: 'rgba(255, 255, 255, 0.1)',
                  color: '#ffffff',
                  fontWeight: 600,
                }}
              >
                Instagram @dewasimart
              </a>
            </div>
          </div>

          <div>
            <h4>Shop Categories</h4>
            <ul className="footer-links">
              {categoriesList.slice(0, splitIdx).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => navigate('catalog', { category: c.name })}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4>More Supplies</h4>
            <ul className="footer-links">
              {categoriesList.slice(splitIdx).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => navigate('catalog', { category: c.name })}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => navigate('account')}>
                  Track Your Orders
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4>Contact &amp; Store Address</h4>
            <ul className="footer-links" style={{ color: '#cbd5cf' }}>
              <li>{STORE_CONTACT_PLACEHOLDERS.address}</li>
              <li>
                Phone:{' '}
                <a href={`tel:${STORE_CONTACT_PLACEHOLDERS.phone}`} style={{ color: '#86efac' }}>
                  +91 {STORE_CONTACT_PLACEHOLDERS.phone}
                </a>
              </li>
              <li>
                WhatsApp:{' '}
                <a
                  href={`https://wa.me/${STORE_CONTACT_PLACEHOLDERS.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#86efac' }}
                >
                  +91 {STORE_CONTACT_PLACEHOLDERS.phone}
                </a>
              </li>
              <li>
                Email:{' '}
                <a href={`mailto:${STORE_CONTACT_PLACEHOLDERS.email}`} style={{ color: '#86efac' }}>
                  {STORE_CONTACT_PLACEHOLDERS.email}
                </a>
              </li>
              <li>Hours: {STORE_CONTACT_PLACEHOLDERS.hours}</li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            &copy; {new Date().getFullYear()} DEWASI MART ({STORE_CONTACT_PLACEHOLDERS.region}).
          </span>
          <span>Serving Jojawar, Pali &amp; Surrounding Villages</span>
        </div>
      </div>
    </footer>
  );
}
