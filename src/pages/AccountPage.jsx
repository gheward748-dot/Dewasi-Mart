import React from 'react';
import { formatINR, useStore } from '../context/StoreContext';

export default function AccountPage() {
  const { orders, customerProfile, navigate } = useStore();

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: '880px' }}>
        <div className="section-header">
          <div>
            <h1 className="section-title">Customer Orders &amp; Saved Address</h1>
            <p className="section-sub">
              Orders placed on this device are stored locally in your browser.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('catalog', { category: 'All' })}
          >
            Continue Shopping
          </button>
        </div>

        {customerProfile.name && (
          <div className="card-box" style={{ marginBottom: '22px' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '6px' }}>Last Saved Delivery Address</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              <strong>{customerProfile.name}</strong> &bull; {customerProfile.phone}
              <br />
              {customerProfile.address}, {customerProfile.village} - {customerProfile.pincode}
            </p>
          </div>
        )}

        {orders.length === 0 ? (
          <div className="card-box" style={{ textAlign: 'center', padding: '40px 20px' }}>
            <h3 style={{ marginBottom: '8px' }}>No orders placed yet</h3>
            <p style={{ color: 'var(--text-muted)' }}>
              Once you place a COD or WhatsApp order, it will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {orders.map((order) => (
              <div key={order.id} className="card-box">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '10px',
                    paddingBottom: '12px',
                    borderBottom: '1px solid var(--border)',
                    marginBottom: '12px',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '1rem' }}>{order.id}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {new Date(order.createdAt).toLocaleString('en-IN')} &bull;{' '}
                      {order.paymentMethod}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="status-pill status-ok">{order.status}</span>
                    <div style={{ fontWeight: 800, marginTop: '4px' }}>
                      {formatINR(order.total)}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Deliver to: {order.customer.name}, {order.customer.address},{' '}
                  {order.customer.village} ({order.customer.pincode})
                </div>

                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.88rem' }}>
                  {order.items.map((item) => (
                    <li key={item.productId}>
                      {item.name} &times; {item.quantity} ({formatINR(item.price * item.quantity)})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}