import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function ConsumerDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { showAlert } = useDialog();

  const [consumer, setConsumer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Account creation modal
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [message, setMessage] = useState(null);

  // Bumped after an action (create account, fulfill, cancel...) to load the data again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    api.get(`/api/consumers/${id}`)
      .then((res) => {
        if (!ignore) setConsumer(res.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.error || 'Failed to load consumer details.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [id, reloadKey]);

  const notify = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((cur) => (cur?.text === text ? null : cur));
    }, 4000);
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setCreatingAccount(true);
    try {
      await api.post(`/api/consumers/${id}/create-account`, {
        email: accountEmail.trim(),
        password: accountPassword,
      });
      notify('success', 'The account has been created! The credentials are now active.');
      setShowAccountModal(false);
      setAccountEmail('');
      setAccountPassword('');
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'An error occurred while creating the account.' });
    } finally {
      setCreatingAccount(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        Loading customer details...
      </div>
    );
  }

  if (error || !consumer) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto', textAlign: 'center' }}>
        <div className="eco-card" style={{ padding: '30px' }}>
          <h2 style={{ color: '#ef4444' }}>Error</h2>
          <p>{error || 'Customer not found.'}</p>
          <Link to="/consumers" className="eco-btn eco-btn-outline">
            ← Back to the customer list
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '850px', margin: '0 auto', paddingBottom: '40px' }}>
      {/* Back button */}
      <div style={{ marginBottom: '16px' }}>
        <Link
          to="/consumers"
          style={{ textDecoration: 'none', color: 'var(--text-muted)', fontSize: '14px', fontWeight: 600 }}
        >
          ← Back to Customers
        </Link>
      </div>

      {/* Header */}
      <div
        className="eco-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
              {consumer.firstName} {consumer.lastName}
            </h1>
            <span className="badge badge-purple">Consumer #{consumer.id}</span>
          </div>
          <p style={{ color: 'var(--text-muted)', margin: '4px 0 0', fontSize: '14px' }}>
            Account details, orders and customer preferences
          </p>
        </div>

        {/* Account Status / Create Account Button */}
        <div>
          {consumer.hasAccount ? (
            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: '#ecfdf5',
                  color: '#065f46',
                  padding: '6px 14px',
                  borderRadius: '20px',
                  fontSize: '13px',
                  fontWeight: 700,
                  border: '1px solid #10b981',
                }}
              >
                ✓ Cont Activ: {consumer.email}
              </span>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Credentials set (they cannot be changed by the admin)
              </div>
            </div>
          ) : (
            isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setAccountEmail('');
                  setAccountPassword('');
                  setShowAccountModal(true);
                }}
                className="eco-btn eco-btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <span>🔑</span> Add Credentials (Email & Password)
              </button>
            )
          )}
        </div>
      </div>

      {message && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '20px',
            background: message.type === 'success' ? '#ecfdf5' : '#fee',
            border: `1px solid ${message.type === 'success' ? '#10b981' : '#fca'}`,
            color: message.type === 'success' ? '#047857' : '#b91c1c',
            fontWeight: 600,
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 800 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Grid of info */}
      <div className="row g-4" style={{ marginBottom: '24px' }}>
        {/* Contact details */}
        <div className="col-12 col-md-6">
          <div className="eco-card" style={{ padding: '22px', height: '100%' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '16px' }}>
              📋 Personal Details
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px' }}>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '12px' }}>First name:</span>
                <strong>{consumer.firstName}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '12px' }}>Last name:</span>
                <strong>{consumer.lastName}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '12px' }}>Phone:</span>
                <strong>{consumer.phoneNumber || '–'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '12px' }}>Login email:</span>
                <strong>{consumer.email || <span style={{ color: '#f59e0b', fontStyle: 'italic' }}>No linked account</span>}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Preferred Categories & Favorites */}
        <div className="col-12 col-md-6">
          <div className="eco-card" style={{ padding: '22px', height: '100%' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>
              🏷️ Food Preferences
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '18px' }}>
              {consumer.preferredCategories?.length > 0 ? (
                consumer.preferredCategories.map((c) => (
                  <span
                    key={c.id}
                    style={{
                      background: 'var(--primary-soft)',
                      color: 'var(--primary)',
                      border: '1px solid var(--primary)',
                      borderRadius: '16px',
                      padding: '4px 12px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                    }}
                  >
                    ✓ {c.name}
                  </span>
                ))
              ) : (
                <span style={{ color: 'var(--text-muted)', fontSize: '13px', fontStyle: 'italic' }}>
                  No saved preferences
                </span>
              )}
            </div>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>
              ⭐ Favorite Businesses
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {consumer.favoriteBusinesses?.length > 0 ? (
                consumer.favoriteBusinesses.map((b) => (
                  <span
                    key={b.id}
                    style={{
                      background: '#fffbeb',
                      color: '#b45309',
                      border: '1px solid #fde68a',
                      borderRadius: '16px',
                      padding: '4px 12px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                    }}
                  >
                    ★ {b.name} ({b.city})
                  </span>
                ))
              ) : (
                <span style={{ color: 'var(--text-muted)', fontSize: '13px', fontStyle: 'italic' }}>
                  No favorite businesses
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="eco-card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>📦</span> Order History ({consumer.orders?.length || 0})
        </h3>

        {consumer.orders?.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="eco-table">
              <thead>
                <tr>
                  <th style={{ width: '80px', textAlign: 'center' }}>Order</th>
                  <th>Package</th>
                  <th>Business</th>
                  <th>Date</th>
                  <th>Price</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {consumer.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="id-cell" style={{ textAlign: 'center' }}>#{o.id}</td>
                    <td style={{ fontWeight: 600 }}>{o.packageName}</td>
                    <td>{o.businessName}</td>
                    <td>{o.createdAt ? new Date(o.createdAt).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--primary)' }}>{Number(o.price || 0).toFixed(2)} lei</td>
                    <td style={{ textAlign: 'center' }}>
                      <span className={`badge ${o.status === 'fulfilled' ? 'badge-green' : o.status === 'ongoing' ? 'badge-amber' : ''}`}>
                        {o.status === 'fulfilled' ? 'Fulfilled' : o.status === 'ongoing' ? 'Ongoing' : 'Expired'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '13.5px' }}>
            This customer has not placed any orders yet.
          </div>
        )}
      </div>

      {/* Create Account Modal */}
      {showAccountModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => setShowAccountModal(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: '16px',
              maxWidth: '460px',
              width: '100%',
              padding: '28px',
              boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 800 }}>
              🔑 Creare Cont pentru {consumer.firstName} {consumer.lastName}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '18px' }}>
              Set the login credentials for this customer. Once created, the credentials become active and can no longer be edited by the administrator.
            </p>

            <form onSubmit={handleCreateAccount}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  required
                  placeholder="user@example.com"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>

              <div style={{ marginBottom: '22px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Initial Password
                </label>
                <input
                  type="password"
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  required
                  placeholder="At least 6 characters"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="eco-btn eco-btn-cancel"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAccount}
                  className="eco-btn eco-btn-primary"
                >
                  {creatingAccount ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

