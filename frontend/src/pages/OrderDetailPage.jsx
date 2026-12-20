import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api, { API_BASE_URL } from '../services/api';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isBusiness, isConsumer, isAdmin } = useAuth();
  const { showConfirm, showAlert } = useDialog();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Bumped after an action (create account, fulfill, cancel...) to load the data again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  // Time of page load, used to tell whether the pickup window has passed (kept stable across renders)
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let ignore = false;
    api.get(`/api/orders/${id}`)
      .then((res) => {
        if (!ignore) setOrder(res.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.error || 'Order not found.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [id, reloadKey]);

  const formatDate = (isoString) => {
    if (!isoString) return '';
    return new Date(isoString).toLocaleString([], {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleCancel = async () => {
    const confirmed = await showConfirm({
      title: 'Cancel order',
      message: `Are you sure you want to cancel order #${order.id}?`,
      confirmText: 'Cancel order',
      variant: 'danger',
    });
    if (!confirmed) return;

    setActionLoading(true);
    try {
      await api.delete(`/api/orders/${order.id}/cancel`);
      navigate('/orders');
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to cancel order.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleFulfill = async () => {
    const confirmed = await showConfirm({
      title: 'Confirm pickup',
      message: `Confirm that the package from order #${order.id} has been picked up by the customer?`,
      confirmText: 'Confirm pickup',
      variant: 'success',
    });
    if (!confirmed) return;

    setActionLoading(true);
    try {
      await api.post(`/api/orders/${order.id}/fulfill`);
      reload();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to fulfill order.' });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <div className="spinner-border text-success" role="status"></div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto' }}>
        <Link to="/orders" className="eco-btn eco-btn-ghost" style={{ marginBottom: '16px' }}>
          ← Back to Orders
        </Link>
        <div className="alert alert-danger">{error || 'Order not found.'}</div>
      </div>
    );
  }

  const pkg = order.package;
  const business = pkg?.business;
  const isFulfilled = !!order.fulfilledAt;
  const isMyStore = isBusiness && user?.business?.id === business?.id;
  // After the 2h pickup window an unfulfilled reservation is expired and is cleaned up automatically
  const isExpired = !isFulfilled && order.limitTime && new Date(order.limitTime).getTime() < now;
  const canCancel = !isFulfilled && !isExpired && (isConsumer || isMyStore || isAdmin);
  const canFulfill = !isFulfilled && !isExpired && (isMyStore || isAdmin);

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto', paddingBottom: '40px' }}>
      <Link to="/orders" className="eco-btn eco-btn-ghost" style={{ marginBottom: '20px' }}>
        ← Back to Orders
      </Link>

      <div className="eco-detail-card" style={{ maxWidth: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800 }}>Order #{order.id}</h1>
          <span className={`badge ${isFulfilled ? 'badge-green' : isExpired ? '' : 'badge-amber'}`} style={{ fontSize: '13px', padding: '6px 12px' }}>
            {isFulfilled ? 'Fulfilled' : isExpired ? 'Expired' : 'Ongoing Reservation'}
          </span>
        </div>

        {pkg?.photo && (
          <img
            src={`${API_BASE_URL}${pkg.photo}`}
            alt={pkg.name}
            style={{ width: '100%', maxHeight: '260px', objectFit: 'cover', borderRadius: '12px', marginBottom: '20px' }}
          />
        )}

        <div className="eco-detail-row">
          <span className="eco-detail-label">Package</span>
          <span className="eco-detail-value" style={{ fontWeight: 700 }}>
            {pkg?.id ? <Link to={`/packages/${pkg.id}`}>{pkg.name}</Link> : pkg?.name}
          </span>
        </div>

        <div className="eco-detail-row">
          <span className="eco-detail-label">Price</span>
          <span className="eco-detail-value" style={{ fontWeight: 700, color: 'var(--primary)' }}>
            {Number(pkg?.price || 0).toFixed(2)} lei
          </span>
        </div>

        <div className="eco-detail-row">
          <span className="eco-detail-label">Reserved At</span>
          <span className="eco-detail-value">{formatDate(order.createdAt)}</span>
        </div>

        {!isFulfilled && order.limitTime && (
          <div className="eco-detail-row">
            <span className="eco-detail-label">Pickup Deadline</span>
            <span className="eco-detail-value" style={{ color: '#b45309', fontWeight: 700 }}>
              {formatTime(order.limitTime)}
            </span>
          </div>
        )}

        {isFulfilled && (
          <div className="eco-detail-row">
            <span className="eco-detail-label">Fulfilled At</span>
            <span className="eco-detail-value" style={{ color: '#059669', fontWeight: 600 }}>
              {formatDate(order.fulfilledAt)}
            </span>
          </div>
        )}

        {business && (
          <div className="eco-detail-row">
            <span className="eco-detail-label">Business</span>
            <span className="eco-detail-value">
              <Link to={`/businesses/${business.id}`}>{business.name}</Link>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                {business.street} {business.houseNumber}, {business.city} • {business.phoneNumber}
              </div>
            </span>
          </div>
        )}

        {order.consumer && (
          <div className="eco-detail-row">
            <span className="eco-detail-label">Customer</span>
            <span className="eco-detail-value">
              {`${order.consumer.firstName ?? ''} ${order.consumer.lastName ?? ''}`.trim() || 'Customer'}
              {order.consumer.phoneNumber ? ` • ${order.consumer.phoneNumber}` : ''}
            </span>
          </div>
        )}

        {(canFulfill || canCancel) && (
          <div style={{ display: 'flex', gap: '10px', marginTop: '24px', flexWrap: 'wrap' }}>
            {canFulfill && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleFulfill}
                className="eco-btn eco-btn-primary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Mark as Fulfilled
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleCancel}
                className="eco-btn eco-btn-danger"
                style={{ flex: canFulfill ? undefined : 1, justifyContent: 'center' }}
              >
                Cancel Order
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

