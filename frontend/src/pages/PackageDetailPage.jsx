import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api, { photoUrl as toPhotoUrl } from '../services/api';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';
import OpeningHoursList, { OpenStatusBadge } from '../components/OpeningHoursList';

export default function PackageDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, isBusiness, isConsumer, isAdmin, updateCurrentUser } = useAuth();
  const { showConfirm, showAlert } = useDialog();

  const [pkg, setPkg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Time of page load, used to tell whether the package has expired (kept stable across renders)
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let ignore = false;
    api.get(`/api/packages/${id}`)
      .then((res) => {
        if (!ignore) setPkg(res.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.error || 'Package not found');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [id]);

  // Favorite state comes from the logged-in user, which is updated when the heart is toggled
  const isFavorite = Boolean(
    pkg?.business?.id &&
      (user?.consumer?.favoriteBusinessIds || []).map(Number).includes(Number(pkg.business.id))
  );

  const handleOrder = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const confirmed = await showConfirm({
      title: 'Confirm reservation',
      message: `Do you want to reserve the package "${pkg?.name}"?`,
      confirmText: 'Reserve package',
      variant: 'primary',
    });
    if (!confirmed) return;

    try {
      await api.post('/api/orders', { packageId: pkg.id });
      navigate('/orders');
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to place order.' });
    }
  };

  const handleDelete = async () => {
    const confirmed = await showConfirm({
      title: 'Delete package',
      message: 'Are you sure you want to delete this package?',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/packages/${id}`);
      navigate('/packages');
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to delete package.' });
    }
  };

  const handleToggleFavorite = async () => {
    if (!pkg?.business?.id) return;
    try {
      const res = await api.post(`/api/consumer/favorites/${pkg.business.id}`);
      const added = res.data?.status === 'added';

      // Keep the cached user in sync so other pages see the updated favorites
      if (user?.consumer) {
        const businessId = Number(pkg.business.id);
        const current = (user.consumer.favoriteBusinessIds || []).map(Number).filter((bid) => bid !== businessId);
        updateCurrentUser({
          ...user,
          consumer: {
            ...user.consumer,
            favoriteBusinessIds: added ? [...current, businessId] : current,
          },
        });
      }
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Could not update favorites.' });
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <div className="spinner-border text-success" role="status"></div>
      </div>
    );
  }

  if (error || !pkg) {
    return <div className="alert alert-danger">{error || 'Package not found'}</div>;
  }

  const photoUrl = toPhotoUrl(pkg.photo);
  const isOwner = isBusiness && user?.business?.id === pkg.business?.id;
  // Packages are available for 24 hours after being published
  const isExpired = pkg.createdAt ? now - new Date(pkg.createdAt).getTime() > 24 * 60 * 60 * 1000 : false;

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleString([], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div>
      <div className="eco-page-header">
        <h1>{pkg.name}</h1>
        <Link to="/packages" className="eco-btn eco-btn-ghost">
          ← Back to Packages
        </Link>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '28px',
          maxWidth: '1000px',
        }}
        className="eco-package-detail-grid"
      >
        <div>
          {photoUrl ? (
            <div
              style={{
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                background: 'var(--bg)',
                boxShadow: 'var(--shadow-sm)',
                border: '1px solid var(--border)',
              }}
            >
              <img src={photoUrl} alt={pkg.name} style={{ width: '100%', height: 'auto', display: 'block' }} />
            </div>
          ) : (
            <div
              style={{
                borderRadius: 'var(--radius-lg)',
                aspectRatio: '4/3',
                background: 'linear-gradient(135deg, var(--primary-soft) 0%, var(--secondary-soft) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <span style={{ fontSize: '4rem' }}>📦</span>
            </div>
          )}
        </div>

        <div className="eco-detail-card" style={{ maxWidth: 'none' }}>
          <div className="eco-detail-row">
            <span className="eco-detail-label">Price</span>
            <span
              className="eco-detail-value"
              style={{
                fontSize: '1.25rem',
                color: 'var(--primary)',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {pkg.discountPercentage ? (
                <>
                  <span style={{ color: '#ef4444' }}>{Number(pkg.price).toFixed(2)} lei</span>
                  <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)', fontSize: '14px' }}>
                    {Number(pkg.originalPrice).toFixed(2)} lei
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: '#fef2f2',
                      color: '#ef4444',
                      border: '1px solid #fecaca',
                      fontSize: '11px',
                      padding: '2px 6px',
                    }}
                  >
                    -{pkg.discountPercentage}%{pkg.isHappyHour && ' Happy Hour'}
                  </span>
                </>
              ) : (
                <>{Number(pkg.price).toFixed(2)} lei</>
              )}
            </span>
          </div>

          {pkg.weightGrams && (
            <div className="eco-detail-row">
              <span className="eco-detail-label">Weight</span>
              <span className="eco-detail-value">
                {pkg.weightGrams >= 1000
                  ? `${Number((pkg.weightGrams / 1000).toFixed(2))} kg (${pkg.weightGrams} g)`
                  : `${pkg.weightGrams} g`}
              </span>
            </div>
          )}

          <div className="eco-detail-row">
            <span className="eco-detail-label">Description</span>
            <span className="eco-detail-value">{pkg.description}</span>
          </div>

          <div className="eco-detail-row">
            <span className="eco-detail-label">Category</span>
            <span className="eco-detail-value">
              <span className="badge badge-amber">{pkg.category?.name}</span>
            </span>
          </div>

          <div className="eco-detail-row">
            <span className="eco-detail-label">Business</span>
            <span className="eco-detail-value" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span>
                {isAdmin ? (
                  <Link to={`/businesses/${pkg.business?.id}`} style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                    {pkg.business?.name}
                  </Link>
                ) : (
                  pkg.business?.name
                )}
              </span>

              {isConsumer && (
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  className={`eco-btn ${isFavorite ? 'eco-btn-danger' : 'eco-btn-ghost'}`}
                  style={{
                    padding: '6px 12px',
                    fontSize: '13px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    border: `1px solid ${isFavorite ? '#ef4444' : 'var(--border)'}`,
                    cursor: 'pointer',
                  }}
                >
                  <i className={`bi ${isFavorite ? 'bi-heart-fill' : 'bi-heart'}`} style={{ color: isFavorite ? '#fff' : '#ef4444' }}></i>
                  {isFavorite ? 'Favorite Business' : 'Add to Favorites'}
                </button>
              )}
            </span>
          </div>

          {pkg.business?.openingHours && (
            <div className="eco-detail-row">
              <span className="eco-detail-label">Pickup hours</span>
              <span className="eco-detail-value">
                <OpenStatusBadge openStatus={pkg.business.openStatus} style={{ marginBottom: '8px' }} />
                <OpeningHoursList hours={pkg.business.openingHours} />
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                  After reserving you have 2 hours to pick the package up, or until closing time if the store closes sooner.
                </div>
              </span>
            </div>
          )}

          <div className="eco-detail-row">
            <span className="eco-detail-label">Created</span>
            <span className="eco-detail-value">{formatDate(pkg.createdAt)}</span>
          </div>

          <div className="eco-detail-actions">
            {(isConsumer || !isAuthenticated) && !pkg.isOrdered && !isExpired && (
              <button
                type="button"
                onClick={handleOrder}
                className="eco-btn eco-btn-primary"
                disabled={pkg.business?.openStatus && !pkg.business.openStatus.isOpenNow}
              >
                {pkg.business?.openStatus && !pkg.business.openStatus.isOpenNow ? 'Store closed right now' : 'Order Now'}
              </button>
            )}

            {(isOwner || isAdmin) && !pkg.isOrdered && !isExpired && (
              <>
                <Link to={`/packages/${pkg.id}/edit`} className="eco-btn eco-btn-ghost">
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="eco-btn eco-btn-danger"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
