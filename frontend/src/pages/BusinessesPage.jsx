import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { useAuth } from '../context/useAuth';
import CityInput from '../components/CityInput';
import OpeningHoursInput from '../components/OpeningHoursInput';
import { OpenStatusBadge } from '../components/OpeningHoursList';
import { defaultOpeningHours } from '../services/openingHours';

export default function BusinessesPage() {
  const { isAdmin } = useAuth();
  const [businesses, setBusinesses] = useState([]);
  const [cities, setCities] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showFilterModal, setShowFilterModal] = useState(false);
  const [filters, setFilters] = useState({ name: '', city: '', businessTypeId: '' });
  const [tempFilters, setTempFilters] = useState({ name: '', city: '', businessTypeId: '' });

  const hasActiveFilters = Boolean(filters.name || filters.city || filters.businessTypeId);

  const handleOpenFilterModal = () => {
    setTempFilters({ ...filters });
    setShowFilterModal(true);
  };

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBiz, setNewBiz] = useState({
    name: '',
    city: '',
    street: '',
    houseNumber: '',
    phoneNumber: '',
    businessTypeId: '',
    email: '',
    password: '',
    openingHours: defaultOpeningHours(),
  });
  const [createError, setCreateError] = useState(null);
  const businessesPage = usePagination(businesses, 15);

  // Bumped after creating a business to load the list again
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const params = {};
        if (filters.name) params.name = filters.name;
        if (filters.city) params.city = filters.city;
        if (filters.businessTypeId) params.businessTypeId = filters.businessTypeId;

        const [bRes, tRes] = await Promise.all([
          api.get('/api/businesses', { params }),
          api.get('/api/business-types'),
        ]);

        if (ignore) return;
        setBusinesses(bRes.data.businesses);
        setCities(bRes.data.cities);
        setTypes(tRes.data);
        if (tRes.data.length > 0) {
          // Preselect the first business type in the create form if none is chosen yet
          setNewBiz((prev) => (prev.businessTypeId ? prev : { ...prev, businessTypeId: tRes.data[0].id }));
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [filters, reloadKey]);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setLoading(true);
    setFilters({ ...tempFilters });
    setShowFilterModal(false);
  };

  const handleResetFilters = () => {
    const cleared = { name: '', city: '', businessTypeId: '' };
    setLoading(true);
    setFilters(cleared);
    setTempFilters(cleared);
    setShowFilterModal(false);
  };

  const handleCreateBusiness = async (e) => {
    e.preventDefault();
    setCreateError(null);
    try {
      await api.post('/api/businesses', newBiz);
      setShowCreateModal(false);
      setNewBiz({
        name: '',
        city: '',
        street: '',
        houseNumber: '',
        phoneNumber: '',
        businessTypeId: types[0]?.id || '',
        email: '',
        password: '',
        openingHours: defaultOpeningHours(),
      });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create business.');
    }
  };

  return (
    <div style={{ maxWidth: '1060px', margin: '0 auto' }}>
      <div className="eco-page-header">
        <h1>Businesses</h1>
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
          {isAdmin && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="eco-btn eco-btn-primary"
            >
              + New Business
            </button>
          )}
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
              maxWidth: '500px',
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
              <h5
                style={{
                  margin: 0,
                  fontWeight: 700,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <i className="bi bi-sliders" style={{ color: '#8b5cf6' }}></i> Filter Businesses
              </h5>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleFilterSubmit}>
              <div style={{ padding: '24px' }}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    Name
                  </label>
                  <input
                    type="text"
                    placeholder="Search by name..."
                    value={tempFilters.name}
                    onChange={(e) => setTempFilters({ ...tempFilters, name: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    City
                  </label>
                  <select
                    value={tempFilters.city}
                    onChange={(e) => setTempFilters({ ...tempFilters, city: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    <option value="">All Cities</option>
                    {cities.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    Business Type
                  </label>
                  <select
                    value={tempFilters.businessTypeId}
                    onChange={(e) => setTempFilters({ ...tempFilters, businessTypeId: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    <option value="">All Business Types</option>
                    {types.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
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
                  onClick={handleResetFilters}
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

      {/* Create Modal */}
      {showCreateModal && (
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
          onClick={() => setShowCreateModal(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: '16px',
              maxWidth: '560px',
              width: '100%',
              boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
              maxHeight: '90vh',
              overflowY: 'auto',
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
              <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text)' }}>
                Create New Business
              </h5>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateBusiness} style={{ padding: '24px' }}>
              {createError && (
                <div style={{ padding: '10px 14px', background: '#fee', color: '#dc2626', borderRadius: '8px', marginBottom: '16px', fontSize: '14px' }}>
                  {createError}
                </div>
              )}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Business Name</label>
                <input
                  type="text"
                  required
                  value={newBiz.name}
                  onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })}
                  className="eco-input"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>City</label>
                  <CityInput
                    required
                    value={newBiz.city}
                    onChange={(e) => setNewBiz({ ...newBiz, city: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Business Type</label>
                  <select
                    value={newBiz.businessTypeId}
                    onChange={(e) => setNewBiz({ ...newBiz, businessTypeId: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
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
                    required
                    value={newBiz.street}
                    onChange={(e) => setNewBiz({ ...newBiz, street: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>House No.</label>
                  <input
                    type="text"
                    required
                    value={newBiz.houseNumber}
                    onChange={(e) => setNewBiz({ ...newBiz, houseNumber: e.target.value })}
                    className="eco-input"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
              </div>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Phone Number</label>
                <input
                  type="text"
                  required
                  value={newBiz.phoneNumber}
                  onChange={(e) => setNewBiz({ ...newBiz, phoneNumber: e.target.value })}
                  className="eco-input"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                />
              </div>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Opening Hours</label>
                <OpeningHoursInput
                  value={newBiz.openingHours}
                  onChange={(openingHours) => setNewBiz({ ...newBiz, openingHours })}
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>User Email (optional)</label>
                  <input
                    type="email"
                    value={newBiz.email}
                    onChange={(e) => setNewBiz({ ...newBiz, email: e.target.value })}
                    className="eco-input"
                    placeholder="partner@example.com"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>User Password (optional)</label>
                  <input
                    type="password"
                    value={newBiz.password}
                    onChange={(e) => setNewBiz({ ...newBiz, password: e.target.value })}
                    className="eco-input"
                    placeholder="Set login password"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="eco-btn eco-btn-cancel"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="eco-btn eco-btn-primary"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Create Business
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Businesses Table */}
      <div className="eco-table-wrap">
        <div style={{ overflowX: 'auto' }}>
          <table className="eco-table">
            <thead>
              <tr>
                <th style={{ width: '80px', textAlign: 'center' }}>ID</th>
                <th>Name</th>
                <th>City</th>
                <th>Street</th>
                <th style={{ textAlign: 'center' }}>No.</th>
                <th>Phone</th>
                <th style={{ textAlign: 'center' }}>Type</th>
                <th>Now</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '30px' }}>
                    <div className="spinner-border text-success" role="status"></div>
                  </td>
                </tr>
              ) : businesses.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <div className="eco-empty">No businesses found.</div>
                  </td>
                </tr>
              ) : (
                businessesPage.pageItems.map((b) => (
                  <tr key={b.id}>
                    <td className="id-cell" style={{ textAlign: 'center' }}>#{b.id}</td>
                    <td>
                      <Link to={`/businesses/${b.id}`} className="table-link" style={{ fontWeight: 600 }}>
                        {b.name}
                      </Link>
                      {isAdmin && b.scheduledDeletionAt && (
                        <span className="badge" style={{ marginLeft: '6px', background: '#fef2f2', color: '#dc2626' }}>
                          Deleted at 00:00
                        </span>
                      )}
                    </td>
                    <td>{b.city}</td>
                    <td>{b.street}</td>
                    <td style={{ textAlign: 'center' }}>{b.houseNumber}</td>
                    <td>{b.phoneNumber}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="badge badge-violet">{b.businessType?.name}</span>
                    </td>
                    <td>
                      <OpenStatusBadge openStatus={b.openStatus} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={businessesPage.page} totalPages={businessesPage.totalPages} totalItems={businessesPage.totalItems} onPageChange={businessesPage.setPage} />
      </div>
    </div>
  );
}
