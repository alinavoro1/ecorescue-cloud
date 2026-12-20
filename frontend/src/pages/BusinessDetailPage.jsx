import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { photoUrl } from '../services/api';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';
import CityInput from '../components/CityInput';
import OpeningHoursInput from '../components/OpeningHoursInput';
import OpeningHoursList, { OpenStatusBadge } from '../components/OpeningHoursList';
import { defaultOpeningHours } from '../services/openingHours';

export default function BusinessDetailPage() {
  const { id } = useParams();
  const { user, isBusiness, isAdmin } = useAuth();
  const { showConfirm, showAlert } = useDialog();
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [types, setTypes] = useState([]);

  // Account creation modal state for Admin
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountError, setAccountError] = useState(null);
  const [accountLoading, setAccountLoading] = useState(false);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get(`/api/businesses/${id}`),
      api.get('/api/business-types'),
    ]).then(([bRes, tRes]) => {
      if (ignore) return;
      setBusiness(bRes.data);
      setEditData({
        name: bRes.data.name || '',
        city: bRes.data.city || '',
        street: bRes.data.street || '',
        houseNumber: bRes.data.houseNumber || '',
        phoneNumber: bRes.data.phoneNumber || '',
        businessTypeId: bRes.data.businessType?.id || '',
        openingHours: bRes.data.openingHours && Object.keys(bRes.data.openingHours).length ? bRes.data.openingHours : defaultOpeningHours(),
      });
      setTypes(tRes.data);
    }).catch((err) => {
      console.error(err);
    }).finally(() => {
      if (!ignore) setLoading(false);
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setAccountError(null);
    setAccountLoading(true);
    try {
      const res = await api.post(`/api/businesses/${id}/create-account`, {
        email: accountEmail,
        password: accountPassword,
      });
      setBusiness((prev) => ({ ...prev, ...res.data }));
      setShowAccountModal(false);
      setAccountEmail('');
      setAccountPassword('');
    } catch (err) {
      setAccountError(err.response?.data?.error || 'Failed to create business account');
    } finally {
      setAccountLoading(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put(`/api/businesses/${id}`, editData);
      setBusiness((prev) => ({ ...prev, ...res.data }));
      setIsEditing(false);
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to update business' });
    }
  };

  const handleDelete = async () => {
    const confirmed = await showConfirm({
      title: 'Delete business',
      message:
        'The business and its login will be deleted tonight at 00:00, after the day\'s pickups. Until then it cannot publish packages or take new reservations, '
        + 'and its offers are hidden. Reservations that are not picked up by midnight are cancelled and the customers notified. The sales history stays in the statistics.',
      confirmText: 'Delete at midnight',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      const res = await api.delete(`/api/businesses/${id}`);
      setBusiness((prev) => ({ ...prev, ...res.data.business }));
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to delete business' });
    }
  };

  const handleCancelDeletion = async () => {
    try {
      const res = await api.post(`/api/businesses/${id}/cancel-deletion`);
      setBusiness((prev) => ({ ...prev, ...res.data.business }));
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to cancel the deletion' });
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <div className="spinner-border text-success" role="status"></div>
      </div>
    );
  }

  if (!business) {
    return <div className="alert alert-danger">Business not found</div>;
  }

  const isOwner = isBusiness && user?.business?.id === business.id;
  const canEdit = isOwner || isAdmin;

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <div className="eco-page-header">
        <h1>{business.name}</h1>
      </div>

      {business.scheduledDeletionAt && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 'var(--radius-md, 10px)', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <i className="bi bi-exclamation-triangle-fill"></i>
          <span style={{ flex: 1 }}>
            This business will be <strong>deleted tonight at 00:00</strong>. It takes no new packages or reservations; reservations not picked up by then will be cancelled.
          </span>
          {isAdmin && (
            <button type="button" onClick={handleCancelDeletion} className="eco-btn eco-btn-ghost" style={{ background: '#fff' }}>
              Cancel deletion
            </button>
          )}
        </div>
      )}

      {isEditing ? (
        <div className="eco-form-card" style={{ marginBottom: '32px' }}>
          <p className="eco-form-title">Edit Business Details</p>
          <form onSubmit={handleUpdate}>
            <div className="eco-form-group" style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Business Name</label>
              <input
                type="text"
                value={editData.name}
                onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                className="eco-form-control"
                required
              />
            </div>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>City</label>
                <CityInput
                  value={editData.city}
                  onChange={(e) => setEditData({ ...editData, city: e.target.value })}
                  className="eco-form-control"
                  required
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Business Type</label>
                <select
                  value={editData.businessTypeId}
                  onChange={(e) => setEditData({ ...editData, businessTypeId: e.target.value })}
                  className="eco-form-control"
                >
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
              <div style={{ flex: 2 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Street</label>
                <input
                  type="text"
                  value={editData.street}
                  onChange={(e) => setEditData({ ...editData, street: e.target.value })}
                  className="eco-form-control"
                  required
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>House No.</label>
                <input
                  type="text"
                  value={editData.houseNumber}
                  onChange={(e) => setEditData({ ...editData, houseNumber: e.target.value })}
                  className="eco-form-control"
                  required
                />
              </div>
            </div>
            <div className="eco-form-group" style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Opening Hours</label>
              <OpeningHoursInput
                value={editData.openingHours}
                onChange={(openingHours) => setEditData({ ...editData, openingHours })}
              />
            </div>
            <div className="eco-form-group" style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Phone Number</label>
              <input
                type="text"
                value={editData.phoneNumber}
                onChange={(e) => setEditData({ ...editData, phoneNumber: e.target.value })}
                className="eco-form-control"
                required
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="submit"
                className="eco-btn eco-btn-primary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="eco-btn eco-btn-cancel"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="eco-detail-card">
          <div className="eco-detail-row">
            <span className="eco-detail-label">ID</span>
            <span className="eco-detail-value">{business.id}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Name</span>
            <span className="eco-detail-value">{business.name}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">City</span>
            <span className="eco-detail-value">{business.city}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Street</span>
            <span className="eco-detail-value">{business.street}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">House No.</span>
            <span className="eco-detail-value">{business.houseNumber}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Phone</span>
            <span className="eco-detail-value">{business.phoneNumber}</span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Business Type</span>
            <span className="eco-detail-value">
              <span className="badge badge-violet">{business.businessType?.name}</span>
            </span>
          </div>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Opening Hours</span>
            <span className="eco-detail-value">
              <OpenStatusBadge openStatus={business.openStatus} style={{ marginBottom: '8px' }} />
              <OpeningHoursList hours={business.openingHours} />
            </span>
          </div>
          {canEdit && (
            <div className="eco-detail-row">
              <span className="eco-detail-label">Account</span>
              <span className="eco-detail-value">
                {business.hasAccount ? (
                  <span className="badge badge-green">✓ {business.userEmail}</span>
                ) : (
                  <span className="badge badge-amber">⚠ No account yet</span>
                )}
              </span>
            </div>
          )}

          <div className="eco-detail-actions" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            {isAdmin ? (
              <>
                {!business.hasAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountModal(true);
                      setAccountError(null);
                    }}
                    className="eco-btn eco-btn-secondary"
                  >
                    🔑 Create Account
                  </button>
                )}
                <Link
                  to={`/businesses/${business.id}/stats`}
                  className="eco-btn"
                  style={{
                    background: 'linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%)',
                    color: '#fff',
                    border: 'none',
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="bi bi-bar-chart-fill"></i> Statistics
                </Link>
                <Link to="/businesses" className="eco-btn eco-btn-ghost">
                  ← Back
                </Link>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="eco-btn eco-btn-ghost"
                >
                  Edit
                </button>
                {!business.scheduledDeletionAt && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="eco-btn eco-btn-danger"
                  >
                    Delete
                  </button>
                )}
              </>
            ) : isOwner ? (
              <>
                <Link to="/packages/new" className="eco-btn eco-btn-primary">
                  + Add Package
                </Link>
                <Link
                  to={`/businesses/${business.id}/stats`}
                  className="eco-btn"
                  style={{
                    background: 'linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%)',
                    color: '#fff',
                    border: 'none',
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="bi bi-bar-chart-fill"></i> Statistics
                </Link>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="eco-btn eco-btn-ghost"
                >
                  Edit
                </button>
              </>
            ) : (
              <Link to="/businesses" className="eco-btn eco-btn-ghost">
                ← Back
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Packages section */}
      <div style={{ marginTop: '40px' }}>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '20px', color: 'var(--text)' }}>
          Packages
        </h2>

        {business.activePackages && business.activePackages.length > 0 ? (
          <div className="eco-packages-grid">
            {business.activePackages.map((pkg) => (
              <div key={pkg.id} className="eco-package-card">
                {pkg.photo ? (
                  <div className="eco-package-image">
                    <img src={photoUrl(pkg.photo)} alt={pkg.name} />
                  </div>
                ) : (
                  <div className="eco-package-image-empty">
                    <span style={{ fontSize: '2.5rem' }}>📦</span>
                  </div>
                )}

                <div className="eco-package-content">
                  <h3 className="eco-package-name">{pkg.name}</h3>
                  <p className="eco-package-description">{pkg.description}</p>

                  <div className="eco-package-meta">
                    <span className="eco-package-price">{Number(pkg.price).toFixed(2)} lei</span>
                    <span className="badge badge-amber">{pkg.category?.name || pkg.category}</span>
                  </div>

                  <div className="eco-package-actions">
                    <Link to={`/packages/${pkg.id}`} className="eco-btn eco-btn-primary" style={{ flex: 1, textAlign: 'center' }}>
                      View
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="eco-empty">No packages found for this business.</div>
        )}
      </div>

      {/* Account Creation Modal for Admin */}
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
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                borderBottom: '1px solid var(--border)',
                padding: '20px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                🔑 Create Account for {business.name}
              </h5>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateAccount} style={{ padding: '24px' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', marginBottom: '16px' }}>
                Set up initial login credentials for this business. Once created, credentials cannot be edited.
              </p>

              {accountError && (
                <div style={{ padding: '10px 14px', background: '#fee', color: '#dc2626', borderRadius: '8px', marginBottom: '16px', fontSize: '14px' }}>
                  {accountError}
                </div>
              )}

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Email Address</label>
                <input
                  type="email"
                  required
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  className="eco-input"
                  placeholder="partner@example.com"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Password</label>
                <input
                  type="password"
                  required
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  className="eco-input"
                  placeholder="••••••••"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="eco-btn eco-btn-cancel"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountLoading}
                  className="eco-btn eco-btn-primary"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  {accountLoading ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
