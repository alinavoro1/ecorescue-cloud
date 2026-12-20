import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { OpenStatusBadge } from '../components/OpeningHoursList';
import api from '../services/api';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function BusinessDashboardPage() {
  const { id: paramId } = useParams();
  const { user, isBusiness, isAdmin } = useAuth();
  const { showConfirm } = useDialog();
  const businessId = paramId || user?.business?.id;

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('reservations'); // 'reservations' | 'packages'
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const historyPage = usePagination(dashboard?.reservationHistory, 15);
  const packagesPage = usePagination(dashboard?.packages, 15);

  const notify = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  };

  // Bumped after an action (create account, fulfill, cancel...) to load the data again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    if (!businessId) return undefined;
    let ignore = false;
    api.get(`/api/businesses/${businessId}/dashboard`)
      .then((res) => {
        if (!ignore) setDashboard(res.data);
      })
      .catch((err) => console.error('Failed to load dashboard:', err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [businessId, reloadKey]);

  const handleFulfillOrder = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Complete order',
      message: `Confirm that order #${orderId} has been picked up by the customer?`,
      confirmText: 'Confirm pickup',
      variant: 'success',
    });
    if (!confirmed) return;
    setActionLoading(true);
    try {
      await api.post(`/api/orders/${orderId}/fulfill`);
      notify('success', `Order #${orderId} has been marked as picked up!`);
      reload();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Could not complete the order.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Cancel order',
      message: `Are you sure you want to cancel order #${orderId}?`,
      confirmText: 'Cancel order',
      variant: 'danger',
    });
    if (!confirmed) return;
    setActionLoading(true);
    try {
      await api.post(`/api/orders/${orderId}/cancel`);
      notify('success', `Order #${orderId} has been cancelled.`);
      reload();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Could not cancel the order.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isBusiness && !isAdmin) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto', textAlign: 'center' }}>
        <div className="eco-card" style={{ padding: '30px' }}>
          <h2>Restricted access</h2>
          <p style={{ color: 'var(--text-muted)' }}>This dashboard is only available to partner businesses.</p>
          <Link to="/" className="eco-btn eco-btn-primary">Back to the home page</Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        <div className="spinner-border text-success" role="status" style={{ marginBottom: '12px' }}></div>
        <div>Loading the business dashboard...</div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="alert alert-danger" style={{ maxWidth: '700px', margin: '40px auto' }}>
        Could not load the data for this business.
      </div>
    );
  }

  const { business, kpis, reservationHistory, packages } = dashboard;

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', paddingBottom: '50px' }}>
      {/* Header */}
      <div className="eco-page-header" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ margin: 0, fontSize: '1.85rem' }}>Business Dashboard</h1>
              <span className="badge badge-green" style={{ fontSize: '13px' }}>{business.name}</span>
            </div>
            <p style={{ color: 'var(--text-muted)', margin: '6px 0 0', fontSize: '14px' }}>
              {business.city}, {business.street} • Manage packages, track reservations and impact
            </p>
            <OpenStatusBadge openStatus={business.openStatus} style={{ marginTop: '8px' }} />
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/packages/new" className="eco-btn eco-btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span>+</span> Publish New Package
            </Link>
            <Link to={`/businesses/${business.id}/stats`} className="eco-btn eco-btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="bi bi-graph-up"></i> Financial Statistics
            </Link>
            <Link to={`/businesses/${business.id}`} className="eco-btn eco-btn-ghost">
              Business Profile
            </Link>
          </div>
        </div>
      </div>

      {business.scheduledDeletionAt && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '10px', padding: '14px 18px', marginBottom: '20px', fontSize: '14px' }}>
          <i className="bi bi-exclamation-triangle-fill" style={{ marginRight: '8px' }}></i>
          An administrator has removed this business from EcoRescue. It will be <strong>deleted tonight at 00:00</strong> together with this account.
          Customers can still pick up their reservations until then; new packages and reservations are no longer possible.
        </div>
      )}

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

      {/* KPI Cards (4 Cards requested) */}
      <div className="row g-3" style={{ marginBottom: '30px' }}>
        {/* 1. Published packages */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '22px',
              borderLeft: '5px solid #3b82f6',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Published
                </span>
                <span style={{ fontSize: '1.4rem', color: '#3b82f6' }}><i className="bi bi-box-seam"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#1e3a8a', marginTop: '6px' }}>
                {kpis.totalPublished}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Total packages created on the platform
            </div>
          </div>
        </div>

        {/* 2. Reserved packages */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '22px',
              borderLeft: '5px solid #f59e0b',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              background: kpis.totalReserved > 0 ? '#fffbeb' : '#fff',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase' }}>
                  Currently Reserved
                </span>
                <span style={{ fontSize: '1.4rem', color: '#f59e0b' }}><i className="bi bi-clock-history"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#b45309', marginTop: '6px' }}>
                {kpis.totalReserved}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: '#92400e', marginTop: '8px' }}>
              {kpis.totalReserved > 0 ? 'Waiting to be picked up by customers' : 'No active reservations'}
            </div>
          </div>
        </div>

        {/* 3. Available packages */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '22px',
              borderLeft: '5px solid #10b981',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Available
                </span>
                <span style={{ fontSize: '1.4rem', color: '#10b981' }}><i className="bi bi-check-circle"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#065f46', marginTop: '6px' }}>
                {kpis.totalAvailable}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Active packages ready to be reserved
            </div>
          </div>
        </div>

        {/* 4. Total revenue & rescued */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '22px',
              borderLeft: '5px solid #8b5cf6',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Revenue Collected
                </span>
                <span style={{ fontSize: '1.4rem', color: '#8b5cf6' }}><i className="bi bi-currency-dollar"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#5b21b6', marginTop: '6px' }}>
                {kpis.totalRevenue} <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>lei</span>
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              From {kpis.totalFulfilled} rescued and picked-up packages
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '10px', borderBottom: '2px solid var(--border)', marginBottom: '24px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('reservations')}
          style={{
            padding: '10px 20px',
            border: 'none',
            background: 'none',
            fontWeight: 700,
            fontSize: '15px',
            cursor: 'pointer',
            borderBottom: activeTab === 'reservations' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'reservations' ? 'var(--primary)' : 'var(--text-muted)',
            marginBottom: '-2px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Reservation History ({reservationHistory.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('packages')}
          style={{
            padding: '10px 20px',
            border: 'none',
            background: 'none',
            fontWeight: 700,
            fontSize: '15px',
            cursor: 'pointer',
            borderBottom: activeTab === 'packages' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'packages' ? 'var(--primary)' : 'var(--text-muted)',
            marginBottom: '-2px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Published Packages ({packages.length})</span>
        </button>
      </div>

      {/* Tab 1: Reservation history */}
      {activeTab === 'reservations' && (
        <div className="eco-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
              All Reservations
            </h2>
            <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Active orders can be marked as picked up directly from here
            </span>
          </div>

          {reservationHistory.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="eco-table">
                <thead>
                  <tr>
                    <th style={{ width: '70px', textAlign: 'center' }}>ID</th>
                    <th>Package</th>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Price</th>
                    <th>Reserved At</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center', width: '200px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {historyPage.pageItems.map((r) => {
                    const isOngoing = r.status === 'ongoing';
                    const isFulfilled = r.status === 'fulfilled';
                    const isCancelled = r.status === 'cancelled';

                    return (
                      <tr key={r.id}>
                        <td className="id-cell" style={{ textAlign: 'center' }}>
                          #{typeof r.id === 'string' ? r.id.replace('hist_', '') : r.id}
                        </td>
                        <td style={{ fontWeight: 700 }}>{r.packageName}</td>
                        <td>{r.consumerName || '–'}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{r.consumerPhone || '–'}</td>
                        <td style={{ fontWeight: 700, color: 'var(--primary)' }}>
                          {Number(r.packagePrice).toFixed(2)} lei
                        </td>
                        <td style={{ fontSize: '13px' }}>
                          {r.createdAt ? new Date(r.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '–'}
                          {isOngoing && r.limitTime && (
                            <div style={{ color: '#b45309', fontWeight: 600, fontSize: '12px' }}>
                              Pick up by {new Date(r.limitTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                        </td>
                        <td>
                          {isOngoing && (
                            <span className="badge badge-amber" style={{ padding: '5px 10px', fontSize: '12px' }}>
                              Awaiting pickup
                            </span>
                          )}
                          {isFulfilled && (
                            <span className="badge badge-green" style={{ padding: '5px 10px', fontSize: '12px' }}>
                              Picked up
                            </span>
                          )}
                          {isCancelled && (
                            <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c', padding: '5px 10px', fontSize: '12px' }}>
                              ✕ Cancelled
                            </span>
                          )}
                          {!isOngoing && !isFulfilled && !isCancelled && (
                            <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>
                              Expired
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {r.canFulfill ? (
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleFulfillOrder(r.id)}
                                className="eco-btn eco-btn-primary"
                                style={{ padding: '6px 12px', fontSize: '12px' }}
                                title="Mark the order as handed to the customer"
                              >
                                ✓ Hand Over
                              </button>
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleCancelOrder(r.id)}
                                className="eco-btn eco-btn-cancel"
                                style={{ padding: '6px 10px', fontSize: '12px' }}
                                title="Cancel this reservation"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                              {isFulfilled ? 'Completed' : 'No actions'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pagination page={historyPage.page} totalPages={historyPage.totalPages} totalItems={historyPage.totalItems} onPageChange={historyPage.setPage} />
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              There are no reservations for this business yet.
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Published packages */}
      {activeTab === 'packages' && (
        <div className="eco-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
              All Published Packages
            </h2>
            <Link to="/packages/new" className="eco-btn eco-btn-primary" style={{ padding: '6px 14px', fontSize: '13px' }}>
              + Add Package
            </Link>
          </div>

          {packages.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="eco-table">
                <thead>
                  <tr>
                    <th style={{ width: '70px', textAlign: 'center' }}>ID</th>
                    <th>Package Name</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Current Status</th>
                    <th>Reserved By</th>
                    <th style={{ textAlign: 'center', width: '150px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {packagesPage.pageItems.map((pkg) => (
                    <tr key={pkg.id}>
                      <td className="id-cell" style={{ textAlign: 'center' }}>#{pkg.id}</td>
                      <td style={{ fontWeight: 700 }}>
                        <Link to={`/packages/${pkg.id}`} style={{ color: 'var(--text)', textDecoration: 'none' }}>
                          {pkg.name}
                        </Link>
                      </td>
                      <td>
                        <span className="badge badge-amber">{pkg.category || 'General'}</span>
                      </td>
                      <td style={{ fontWeight: 700, color: 'var(--primary)' }}>
                        {pkg.price.toFixed(2)} lei
                      </td>
                      <td>
                        {pkg.status === 'available' && (
                          <span className="badge badge-green">✓ Available</span>
                        )}
                        {pkg.status === 'reserved' && (
                          <span className="badge badge-amber">⏳ Reserved</span>
                        )}
                        {pkg.status === 'fulfilled' && (
                          <span className="badge badge-purple">✓ Picked up</span>
                        )}
                        {pkg.status === 'expired' && (
                          <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>Expired</span>
                        )}
                      </td>
                      <td>
                        {pkg.consumerName ? (
                          <span style={{ fontWeight: 600 }}>{pkg.consumerName}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>–</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <Link to={`/packages/${pkg.id}`} className="eco-btn eco-btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }}>
                            View
                          </Link>
                          <Link to={`/packages/${pkg.id}/edit`} className="eco-btn eco-btn-ghost" style={{ padding: '5px 10px', fontSize: '12px' }}>
                            Edit
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination page={packagesPage.page} totalPages={packagesPage.totalPages} totalItems={packagesPage.totalItems} onPageChange={packagesPage.setPage} />
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              You have not published any packages yet. Click "+ Add Package" to get started!
            </div>
          )}
        </div>
      )}
    </div>
  );
}

