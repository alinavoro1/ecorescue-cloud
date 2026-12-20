import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function OrdersPage() {
  const { user, isAdmin, isBusiness, isConsumer } = useAuth();
  const { showConfirm } = useDialog();
  const [orders, setOrders] = useState({ ongoing: [], past: [] });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  // Filter modal
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [filterPackageName, setFilterPackageName] = useState('');
  const [tempFilterPackageName, setTempFilterPackageName] = useState('');
  const ongoingPage = usePagination(orders.ongoing, 9);
  const pastPage = usePagination(orders.past, 9);

  const hasActiveFilters = Boolean(filterPackageName);

  const handleOpenFilterModal = () => {
    setTempFilterPackageName(filterPackageName);
    setShowFilterModal(true);
  };

  const notify = (type, text, duration = 3500) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((current) => (current?.text === text ? null : current));
    }, duration);
  };

  // Bumped after cancel/fulfill to load the orders again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;
    const params = {};
    if (filterPackageName) params.packageName = filterPackageName;
    api.get('/api/orders', { params })
      .then((res) => {
        if (!ignore) setOrders(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    // Ignore an older answer if the filter changed in the meantime
    return () => {
      ignore = true;
    };
  }, [filterPackageName, reloadKey]);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    if (tempFilterPackageName !== filterPackageName) setLoading(true);
    setFilterPackageName(tempFilterPackageName);
    setShowFilterModal(false);
  };

  const handleResetFilter = () => {
    if (filterPackageName) setLoading(true);
    setFilterPackageName('');
    setTempFilterPackageName('');
    setShowFilterModal(false);
  };

  const handleCancel = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Cancel order',
      message: 'Are you sure you want to cancel this order?',
      confirmText: 'Cancel order',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/orders/${orderId}/cancel`);
      notify('success', 'Order cancelled successfully.');
      reload();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to cancel order.');
    }
  };

  const handleFulfill = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Confirm pickup',
      message: 'Confirm that this package has been picked up by the customer?',
      confirmText: 'Confirm pickup',
      variant: 'success',
    });
    if (!confirmed) return;
    try {
      await api.post(`/api/orders/${orderId}/fulfill`);
      notify('success', 'Order marked as fulfilled!');
      reload();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to fulfill order.');
    }
  };

  const formatDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleString([], {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatPickupDeadline = (isoString) => {
    if (!isoString) return '';
    // The deadline comes from the server: 2 hours after the reservation, or the closing time if sooner
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getPageTitle = () => {
    if (isAdmin) return 'All Orders';
    if (isConsumer) return 'My Orders';
    return 'Orders';
  };

  return (
    <div>
      <div className="eco-page-header">
        <h1>{getPageTitle()}</h1>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={handleOpenFilterModal}
            className="eco-btn"
            style={{
              background: 'linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%)',
              color: '#fff',
              border: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
              position: 'relative',
            }}
          >
            <i className="bi bi-sliders"></i> Filter
            {hasActiveFilters && (
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#fbbf24',
                  boxShadow: '0 0 0 2px #8b5cf6, 0 0 6px #fbbf24',
                  display: 'inline-block',
                  marginLeft: '4px',
                }}
                title="Filters active"
              />
            )}
          </button>
        </div>
      </div>

      {/* Filter Modal */}
      {showFilterModal && (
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
          onClick={() => setShowFilterModal(false)}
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
            <div style={{ borderBottom: '1px solid var(--border)', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="bi bi-sliders" style={{ color: '#8b5cf6' }}></i> Filter Orders
              </h5>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleApplyFilter}>
              <div style={{ padding: '24px' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    Package Name
                  </label>
                  <input
                    type="text"
                    value={tempFilterPackageName}
                    onChange={(e) => setTempFilterPackageName(e.target.value)}
                    placeholder="Search package name..."
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--border)', padding: '16px 24px', display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowFilterModal(false)}
                  className="eco-btn eco-btn-cancel"
                  style={{ margin: 0, flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResetFilter}
                  className="eco-btn eco-btn-ghost"
                  style={{ margin: 0, flex: 1, justifyContent: 'center' }}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  className="eco-btn eco-btn-primary"
                  style={{ margin: 0, flex: 1.2, background: '#8b5cf6', border: 'none', justifyContent: 'center' }}
                >
                  Apply Filters
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {message && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: 'var(--radius-sm)',
            marginBottom: '20px',
            background: message.type === 'success' ? '#ecfdf5' : '#fee',
            border: `1px solid ${message.type === 'success' ? '#10b981' : '#fca'}`,
            color: message.type === 'success' ? '#059669' : '#b91c1c',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
          }}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'inherit',
              fontSize: '16px',
              padding: '0 4px',
              lineHeight: 1,
            }}
            title="Close"
          >
            ✕
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px' }}>
          <div className="spinner-border text-success" role="status"></div>
        </div>
      ) : (
        <>
          {/* Ongoing Orders */}
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '16px' }}>Ongoing Orders</h2>
          {orders.ongoing.length > 0 ? (
            <div style={{ marginBottom: '40px' }}>
            <div className="eco-orders-grid">
              {ongoingPage.pageItems.map((order) => {
                const pkg = order.package;
                const business = pkg?.business;
                const isMyStore = isBusiness && user?.business?.id === business?.id;

                return (
                  <div key={order.id} className="eco-order-card" style={{ borderLeft: '4px solid var(--primary)' }}>
                    <div className="eco-order-header">
                      <Link to={`/orders/${order.id}`} className="eco-order-id" style={{ textDecoration: 'none', color: 'inherit' }}>
                        Order #{order.id}
                      </Link>
                      <div className="eco-order-date">{formatDate(order.createdAt)}</div>
                    </div>

                    <div className="eco-order-package">
                      <div className="eco-order-label">Package</div>
                      <h3 className="eco-order-package-name">{pkg?.name}</h3>
                      <div className="eco-order-price">{Number(pkg?.price || 0).toFixed(2)} lei</div>
                    </div>

                    {isConsumer && (
                      <div
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          padding: '16px',
                          borderRadius: '12px',
                          marginTop: '20px',
                          color: '#b45309',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <i className="bi bi-clock-history" style={{ fontSize: '18px' }}></i>
                        You have until {formatPickupDeadline(order.limitTime)} to pick up your package!
                      </div>
                    )}

                    {isMyStore && (
                      <div
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          padding: '16px',
                          borderRadius: '12px',
                          marginTop: '20px',
                          color: '#b45309',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <i className="bi bi-clock-history" style={{ fontSize: '18px' }}></i>
                        Pickup limit: {formatPickupDeadline(order.limitTime)}
                      </div>
                    )}

                    <div className="eco-order-section">
                      <div className="eco-order-label">Business</div>
                      <div className="eco-order-value">{business?.name}</div>
                      <div className="eco-order-sub">
                        {business?.street} {business?.houseNumber}, {business?.city} • {business?.phoneNumber}
                      </div>
                    </div>

                    {order.consumer && (
                      <div className="eco-order-section">
                        <div className="eco-order-label">Customer</div>
                        <div className="eco-order-value">{`${order.consumer.firstName ?? ''} ${order.consumer.lastName ?? ''}`.trim() || 'Customer'}</div>
                        <div className="eco-order-sub">{order.consumer.phoneNumber}</div>
                      </div>
                    )}

                    <div className="eco-order-actions" style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
                      <Link
                        to={`/orders/${order.id}`}
                        className="eco-btn eco-btn-ghost"
                        style={{ padding: '8px 14px', justifyContent: 'center' }}
                      >
                        Details
                      </Link>

                      {isMyStore && (
                        <button
                          type="button"
                          onClick={() => handleFulfill(order.id)}
                          className="eco-btn eco-btn-primary"
                          style={{ flex: 1, justifyContent: 'center' }}
                        >
                          Mark as Fulfilled
                        </button>
                      )}

                      {(isConsumer || isMyStore || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleCancel(order.id)}
                          className="eco-btn eco-btn-danger"
                          style={{ padding: '8px 14px' }}
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <Pagination page={ongoingPage.page} totalPages={ongoingPage.totalPages} totalItems={ongoingPage.totalItems} onPageChange={ongoingPage.setPage} />
            </div>
          ) : (
            <div className="eco-empty" style={{ marginBottom: '40px' }}>
              No ongoing orders.
            </div>
          )}

          {/* Past Orders */}
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '16px' }}>Past Orders</h2>
          {orders.past.length > 0 ? (
            <div>
            <div className="eco-orders-grid">
              {pastPage.pageItems.map((order) => {
                const pkg = order.package;
                const business = pkg?.business;
                const isFulfilled = !!order.fulfilledAt;

                return (
                  <div key={order.id} className="eco-order-card" style={{ borderLeft: '4px solid #94a3b8' }}>
                    <div className="eco-order-header">
                      <Link to={`/orders/${order.id}`} className="eco-order-id" style={{ textDecoration: 'none', color: 'inherit' }}>
                        Order #{order.id}
                      </Link>
                      <div className="eco-order-date">{formatDate(order.createdAt)}</div>
                    </div>

                    <div className="eco-order-package">
                      <div className="eco-order-label">Package</div>
                      <h3 className="eco-order-package-name">{pkg?.name}</h3>
                      <div className="eco-order-price">{Number(pkg?.price || 0).toFixed(2)} lei</div>
                    </div>

                    <div style={{ marginTop: '16px' }}>
                      {isFulfilled ? (
                        <div
                          style={{
                            background: '#ecfdf5',
                            border: '1px solid #a7f3d0',
                            padding: '12px',
                            borderRadius: '10px',
                            color: '#059669',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <i className="bi bi-check-circle-fill"></i>
                          Fulfilled on {formatDate(order.fulfilledAt)}
                        </div>
                      ) : (
                        <div
                          style={{
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            padding: '12px',
                            borderRadius: '10px',
                            color: '#b91c1c',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <i className="bi bi-x-circle-fill"></i>
                          Cancelled / Expired
                        </div>
                      )}
                    </div>

                    <div className="eco-order-section" style={{ marginTop: '16px' }}>
                      <div className="eco-order-label">Business</div>
                      <div className="eco-order-value">{business?.name}</div>
                      <div className="eco-order-sub">
                        {business?.street} {business?.houseNumber}, {business?.city}
                      </div>
                    </div>

                    {order.consumer && (
                      <div className="eco-order-section">
                        <div className="eco-order-label">Customer</div>
                        <div className="eco-order-value">{`${order.consumer.firstName ?? ''} ${order.consumer.lastName ?? ''}`.trim() || 'Customer'}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <Pagination page={pastPage.page} totalPages={pastPage.totalPages} totalItems={pastPage.totalItems} onPageChange={pastPage.setPage} />
            </div>
          ) : (
            <div className="eco-empty">No past orders.</div>
          )}
        </>
      )}
    </div>
  );
}
