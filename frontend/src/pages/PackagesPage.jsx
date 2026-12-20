import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { photoUrl as toPhotoUrl } from '../services/api';
import { describeOpenStatus } from '../services/openingHours';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';

export default function PackagesPage() {
  const { user, isAuthenticated, isBusiness, isConsumer, isAdmin } = useAuth();
  const { showConfirm, showAlert } = useDialog();
  const navigate = useNavigate();

  const [data, setData] = useState({ packages: [], favoritePackages: [], available: [], ongoing: [], expired: [] });
  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  // [{ city, availablePackages, openNowPackages }] for the city picker
  const [cityStats, setCityStats] = useState([]);
  const [citiesLoaded, setCitiesLoaded] = useState(false);

  // Bumped after an order, a deletion or a preference change to load the packages again
  const [reloadKey, setReloadKey] = useState(0);
  const fetchPackages = () => setReloadKey((k) => k + 1);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showPrefModal, setShowPrefModal] = useState(false);

  // Customers and visitors first pick a city; businesses and admins see their packages directly
  const isShopper = !isAdmin && !isBusiness;
  const cityKey = `ecorescue_city_${user?.id ?? 'guest'}`;

  const [filters, setFilters] = useState(() => ({
    name: '',
    category: '',
    city: isShopper ? localStorage.getItem(cityKey) || '' : '',
    minPrice: '',
    maxPrice: '',
  }));

  // Staged filters inside modal (so Cancel discards changes)
  const [tempFilters, setTempFilters] = useState({
    name: '',
    category: '',
    city: '',
    minPrice: '',
    maxPrice: '',
  });

  const needsCity = isShopper && !filters.city;

  // Remember the chosen city for the next visit (per account, or for the visitor)
  const rememberCity = (city) => {
    if (!isShopper) return;
    if (city) localStorage.setItem(cityKey, city);
    else localStorage.removeItem(cityKey);
  };

  const chooseCity = (city) => {
    setLoading(true);
    setFilters((prev) => ({ ...prev, city }));
    rememberCity(city);
  };

  const changeCity = () => {
    setFilters((prev) => ({ ...prev, city: '' }));
    rememberCity('');
    // Fresh package counts for the city picker
    fetchPackages();
  };

  // For customers the city is always set, so it does not count as an extra filter
  const hasActiveFilters = Boolean(
    filters.name || filters.category || (!isShopper && filters.city) || filters.minPrice || filters.maxPrice
  );

  const handleOpenFilterModal = () => {
    setTempFilters({ ...filters });
    setShowFilterModal(true);
  };

  const handleTempFilterChange = (e) => {
    setTempFilters({ ...tempFilters, [e.target.name]: e.target.value });
  };

  // Helper to scope preferences per account so they never leak between users or guest sessions
  const getPrefKey = (u) => (u?.id ? `ecorescue_prefs_user_${u.id}` : 'ecorescue_prefs_guest');

  // Preferences scoped to the active user (or guest); customers are synced from the DB below
  const [preferredCats, setPreferredCats] = useState(() => {
    try {
      const stored = localStorage.getItem(getPrefKey(user));
      return stored ? JSON.parse(stored).map(Number) : [];
    } catch {
      return [];
    }
  });

  // Staged preferences inside modal (so Cancel discards changes)
  const [modalSelectedCats, setModalSelectedCats] = useState([]);
  const [message, setMessage] = useState(null);

  // Auto-dismissing notification helper
  const notify = (type, text, duration = 3500) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((current) => (current?.text === text ? null : current));
    }, duration);
  };

  const handleOpenPreferencesModal = async () => {
    // 1. Instant fallback from localStorage
    try {
      const key = getPrefKey(user);
      const stored = localStorage.getItem(key);
      if (stored) {
        const nums = JSON.parse(stored).map(Number);
        setPreferredCats(nums);
        setModalSelectedCats(nums);
      } else {
        setModalSelectedCats(preferredCats.map(Number));
      }
    } catch {
      setModalSelectedCats(preferredCats.map(Number));
    }

    setShowPrefModal(true);

    // 2. Fresh sync from DB if consumer
    if (isConsumer) {
      try {
        const res = await api.get('/api/consumer/profile');
        const dbCatIds = (res.data?.preferredCategories || []).map((c) => Number(c.id));
        setPreferredCats(dbCatIds);
        setModalSelectedCats(dbCatIds);
        localStorage.setItem(getPrefKey(user), JSON.stringify(dbCatIds));
      } catch (err) {
        console.error('Error refreshing preferences from profile:', err);
      }
    }
  };


  // Categories, and the cities with their package counts (reloaded with the packages so the counts stay current)
  useEffect(() => {
    let ignore = false;
    Promise.all([api.get('/api/categories'), api.get('/api/packages/cities')])
      .then(([catRes, cityRes]) => {
        if (ignore) return;
        setCategories(catRes.data);
        setCityStats(cityRes.data);
        setCities(cityRes.data.map((c) => c.city));
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setCitiesLoaded(true);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const userId = user?.id;

  // Packages (the server also applies the customer's saved category preferences)
  useEffect(() => {
    // Nothing to load until a customer has chosen a city
    if (needsCity) return undefined;

    let ignore = false;
    const params = {};
    if (filters.name) params.name = filters.name;
    if (filters.category) params.category = filters.category;
    if (filters.city) params.city = filters.city;
    if (filters.minPrice) params.minPrice = filters.minPrice;
    if (filters.maxPrice) params.maxPrice = filters.maxPrice;

    api.get('/api/packages', { params })
      .then((res) => {
        if (!ignore) setData(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [filters, reloadKey, userId, needsCity]);

  // Customers keep their preferred categories in the database: sync them (and the local copy)
  useEffect(() => {
    // Clean up a legacy, unscoped preferences key
    localStorage.removeItem('ecorescue_preferred_categories');
    if (!isConsumer || !userId) return undefined;

    let ignore = false;
    api.get('/api/consumer/profile')
      .then((res) => {
        if (ignore) return;
        const dbCatIds = (res.data?.preferredCategories || []).map((c) => Number(c.id));
        setPreferredCats(dbCatIds);
        localStorage.setItem(`ecorescue_prefs_user_${userId}`, JSON.stringify(dbCatIds));
      })
      .catch((err) => console.error('Failed to load consumer preferences from DB:', err));
    return () => {
      ignore = true;
    };
  }, [userId, isConsumer]);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    const committed = { ...tempFilters };
    // Customers always browse one city
    if (isShopper && !committed.city) committed.city = filters.city;
    setLoading(true);
    setFilters(committed);
    rememberCity(committed.city);
    setShowFilterModal(false);
  };

  const handleResetFilter = () => {
    // Reset the other filters but keep the customer's city
    const cleared = { name: '', category: '', city: isShopper ? filters.city : '', minPrice: '', maxPrice: '' };
    setLoading(true);
    setFilters(cleared);
    setTempFilters(cleared);
    setShowFilterModal(false);
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    const committed = modalSelectedCats.map(Number);
    try {
      setPreferredCats(committed);
      localStorage.setItem(getPrefKey(user), JSON.stringify(committed));
      if (isConsumer) {
        await api.put('/api/consumer/profile', {
          preferredCategoryIds: committed,
          preferredCategories: committed,
        });
      }
      setShowPrefModal(false);
      notify('success', 'Preferences updated! Only the selected categories are shown.');
      fetchPackages();
    } catch (err) {
      await showAlert({ title: 'Error', message: err.response?.data?.error || 'Failed to update preferences' });
    }
  };

  const toggleModalCategoryPref = (rawId) => {
    const catId = Number(rawId);
    setModalSelectedCats((prev) => {
      const nums = prev.map(Number);
      return nums.includes(catId)
        ? nums.filter((id) => id !== catId)
        : [...nums, catId];
    });
  };

  const removeCategoryPref = async (rawId) => {
    const catId = Number(rawId);
    const updated = preferredCats.map(Number).filter((id) => id !== catId);
    setPreferredCats(updated);
    localStorage.setItem(getPrefKey(user), JSON.stringify(updated));
    if (isConsumer) {
      try {
        await api.put('/api/consumer/profile', { preferredCategoryIds: updated, preferredCategories: updated });
      } catch {}
    }
    notify('success', 'The category has been removed from your preferences.');
    fetchPackages();
  };

  const clearAllPreferences = async () => {
    setPreferredCats([]);
    localStorage.removeItem(getPrefKey(user));
    if (isConsumer) {
      try {
        await api.put('/api/consumer/profile', { preferredCategoryIds: [], preferredCategories: [] });
      } catch {}
    }
    notify('success', 'All preferences have been reset.');
    // The server filters packages by the saved preferences, so reload the list without them
    fetchPackages();
  };

  const handleOrder = async (pkgId) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const confirmed = await showConfirm({
      title: 'Confirm reservation',
      message: 'Do you want to reserve this package?',
      confirmText: 'Reserve package',
      variant: 'primary',
    });
    if (!confirmed) return;

    try {
      await api.post('/api/orders', { packageId: pkgId });
      notify('success', 'Order placed successfully! Check your orders tab.');
      fetchPackages();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to place order.');
    }
  };

  const handleDelete = async (pkgId) => {
    const confirmed = await showConfirm({
      title: 'Delete package',
      message: 'Are you sure you want to delete this package?',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/packages/${pkgId}`);
      notify('success', 'Package deleted successfully.');
      fetchPackages();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to delete package.');
    }
  };

  // Filter lists based on preferences if any are set
  const filterByPreferences = (list = []) => {
    if (!preferredCats || preferredCats.length === 0) return list;
    const catNums = preferredCats.map(Number);
    return list.filter((pkg) => pkg.category && catNums.includes(Number(pkg.category.id)));
  };

  const displayedPackages = filterByPreferences(data.packages || []);
  const displayedAvailable = filterByPreferences(data.available || []);
  const displayedOngoing = data.ongoing || [];
  const displayedExpired = data.expired || [];
  const displayedFavorites = filterByPreferences(data.favoritePackages || []);

  const availablePage = usePagination(displayedAvailable, 12);
  const ongoingPage = usePagination(displayedOngoing, 12);
  const expiredPage = usePagination(displayedExpired, 12);
  const favoritesPage = usePagination(displayedFavorites, 8);
  const packagesPage = usePagination(displayedPackages, 12);

  const renderPackageCard = (pkg, isExpired = false) => {
    const photoUrl = toPhotoUrl(pkg.photo);
    const canManage = isAdmin || (isBusiness && user?.business?.id === pkg.business?.id);
    const openStatus = pkg.business?.openStatus;
    // Customers and guests cannot reserve from a store that is closed right now
    const isClosed = (isConsumer || !isAuthenticated) && openStatus && !openStatus.isOpenNow;

    return (
      <div key={pkg.id} className={`eco-package-card${isClosed ? ' is-closed' : ''}`}>
        {isClosed && <span className="eco-closed-ribbon">Closed</span>}
        {photoUrl ? (
          <div className="eco-package-image">
            <img src={photoUrl} alt={pkg.name} />
          </div>
        ) : (
          <div className="eco-package-image-empty">
            <span style={{ fontSize: '2.5rem' }}>📦</span>
          </div>
        )}

        <div className="eco-package-content">
          <div style={{ marginBottom: '6px' }}>
            <span className="badge badge-amber">{pkg.category?.name || 'General'}</span>
            {isExpired && (
              <span className="badge badge-green" style={{ marginLeft: '6px', ...(pkg.isFulfilled ? {} : { background: '#f1f5f9', color: '#64748b' }) }}>
                {pkg.isFulfilled ? 'Picked up' : 'Expired'}
              </span>
            )}
          </div>
          <h3 className="eco-package-name" style={{ marginTop: 0 }}>{pkg.name}</h3>
          <p className="eco-package-description">{pkg.description}</p>

          <div className="eco-package-meta">
            {pkg.discountPercentage ? (
              <>
                <span className="eco-package-price" style={{ color: '#ef4444' }}>
                  {Number(pkg.price).toFixed(2)} lei
                </span>
                <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)', fontSize: '13px', marginLeft: '6px' }}>
                  {Number(pkg.originalPrice).toFixed(2)} lei
                </span>
                <span
                  className="badge"
                  style={{
                    marginLeft: '6px',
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
              <span className="eco-package-price">{Number(pkg.price).toFixed(2)} lei</span>
            )}
          </div>

          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
            from <strong>{pkg.business?.name}</strong>
            {pkg.weightGrams ? ` • ~${pkg.weightGrams >= 1000 ? `${Number((pkg.weightGrams / 1000).toFixed(2))} kg` : `${pkg.weightGrams} g`}` : ''}
          </div>
          {openStatus && !isExpired && (
            <div style={{ fontSize: '12px', marginTop: '4px', color: openStatus.isOpenNow ? 'var(--primary-dark)' : 'var(--text-muted)', fontWeight: 600 }}>
              <i className={`bi ${openStatus.isOpenNow ? 'bi-clock' : 'bi-moon'}`} style={{ marginRight: '4px' }}></i>
              {describeOpenStatus(openStatus)}
            </div>
          )}

          <div className="eco-package-actions" style={{ marginTop: '12px' }}>
            <Link to={`/packages/${pkg.id}`} className="eco-btn eco-btn-primary" style={{ flex: 1, textAlign: 'center' }}>
              View
            </Link>

            {canManage && !isExpired && !pkg.isOrdered && (
              <>
                <Link to={`/packages/${pkg.id}/edit`} className="eco-btn eco-btn-ghost">
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(pkg.id)}
                  className="eco-btn eco-btn-danger"
                >
                  Delete
                </button>
              </>
            )}

            {/* Only consumers can order; guests are sent to the login page */}
            {(isConsumer || !isAuthenticated) && !pkg.isOrdered && !isExpired && (
              <button
                type="button"
                onClick={() => handleOrder(pkg.id)}
                className="eco-btn eco-btn-secondary"
                disabled={isClosed}
                title={isClosed ? 'The store is closed right now' : undefined}
              >
                {isClosed ? 'Closed' : 'Order'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const isAdminOrBusiness = isAdmin || isBusiness;

  return (
    <div>
      <div className="eco-page-header">
        <h1>
          {isShopper && filters.city ? (
            <>
              <i className="bi bi-geo-alt-fill" style={{ color: 'var(--primary)', marginRight: '6px' }}></i>
              Packages in {filters.city}
            </>
          ) : isShopper ? (
            'Find Packages Near You'
          ) : (
            'All Packages'
          )}
        </h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {isShopper && filters.city && (
            <button type="button" onClick={changeCity} className="eco-btn eco-btn-ghost">
              <i className="bi bi-arrow-left-right"></i> Change city
            </button>
          )}
          {isBusiness && (
            <Link to="/packages/new" className="eco-btn eco-btn-primary">
              + Add Package
            </Link>
          )}
          {!needsCity && (
            <button onClick={fetchPackages} className="eco-btn eco-btn-primary">
              Refresh
            </button>
          )}
        </div>
      </div>

      {needsCity ? (
        <div className="eco-card eco-city-picker">
          <div className="eco-city-picker-icon">
            <i className="bi bi-geo-alt-fill"></i>
          </div>
          <h2>Where are you looking for food?</h2>
          <p>Choose your city to see the surprise packages you can reserve nearby.</p>
          {!citiesLoaded ? (
            <div style={{ padding: '20px' }}>
              <div className="spinner-border text-success" role="status"></div>
            </div>
          ) : cityStats.length === 0 ? (
            <div className="eco-empty">There are no partner businesses yet.</div>
          ) : (
            <div className="eco-city-grid">
              {cityStats.map((c) => (
                <button
                  key={c.city}
                  type="button"
                  className="eco-city-option"
                  onClick={() => chooseCity(c.city)}
                >
                  <span className="eco-city-name">
                    <i className="bi bi-geo-alt"></i> {c.city}
                  </span>
                  <span className={`eco-city-count${c.availablePackages > 0 ? ' has-packages' : ''}`}>
                    {c.availablePackages === 0
                      ? 'No packages right now'
                      : `${c.availablePackages} package${c.availablePackages === 1 ? '' : 's'} available`}
                  </span>
                  {c.availablePackages > 0 && (
                    <span className="eco-city-open-count">
                      {c.openNowPackages === c.availablePackages
                        ? 'all at open stores'
                        : c.openNowPackages === 0
                          ? 'stores closed right now'
                          : `${c.openNowPackages} at stores open now`}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Action Buttons: Filter Packages & Set Preferences */}
      <div style={{ marginBottom: '24px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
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
          <i className="bi bi-sliders"></i> Filter Packages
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

        {/* Preferences Button and Active Pills */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleOpenPreferencesModal}
            className="eco-btn"
            style={{
              background: 'linear-gradient(135deg, #34d399 0%, #10b981 100%)',
              color: '#fff',
              border: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
              position: 'relative',
            }}
          >
            <i className="bi bi-sliders2"></i> Set Preferences
            {preferredCats.length > 0 && (
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#fbbf24',
                  boxShadow: '0 0 0 2px #10b981, 0 0 6px #fbbf24',
                  display: 'inline-block',
                  marginLeft: '4px',
                }}
                title="Preferences active"
              />
            )}
          </button>

          {preferredCats.length > 0 ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                Active Preferences:
              </span>
              {preferredCats.map((catId) => {
                const cat = categories.find((c) => Number(c.id) === Number(catId));
                if (!cat) return null;
                return (
                  <span
                    key={cat.id}
                    className="badge badge-amber"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12.5px',
                      padding: '5px 10px',
                      borderRadius: '20px',
                    }}
                  >
                    {cat.name}
                    <button
                      type="button"
                      onClick={() => removeCategoryPref(cat.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        color: 'inherit',
                        display: 'inline-flex',
                        alignItems: 'center',
                        fontSize: '14px',
                        lineHeight: 1,
                      }}
                      title={`Remove ${cat.name}`}
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
              <button
                type="button"
                onClick={clearAllPreferences}
                className="eco-btn eco-btn-ghost"
                style={{ padding: '4px 10px', fontSize: '12px' }}
              >
                Clear All
              </button>
            </div>
          ) : (
            <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              (No preferences active – showing all categories)
            </span>
          )}
        </div>
      </div>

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
        <div style={{ textAlign: 'center', padding: '40px' }}>
          <div className="spinner-border text-success" role="status"></div>
        </div>
      ) : isAdminOrBusiness ? (
        <div>
          {/* Available Packages */}
          <div style={{ marginBottom: '40px' }}>
            <div style={{ display: 'flex', alignContent: 'center', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: 'var(--primary)', display: 'inline-block' }}></span>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
                Available <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.95rem' }}>({displayedAvailable.length})</span>
              </h2>
            </div>
            {displayedAvailable.length > 0 ? (
              <>
              <div className="eco-packages-grid">
                {availablePage.pageItems.map((pkg) => renderPackageCard(pkg, false))}
              </div>
              <Pagination page={availablePage.page} totalPages={availablePage.totalPages} totalItems={availablePage.totalItems} onPageChange={availablePage.setPage} />
              </>
            ) : (
              <div className="eco-empty" style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                No available packages matching your filters or preferences.
              </div>
            )}
          </div>

          {/* Ongoing Packages */}
          <div style={{ marginBottom: '40px' }}>
            <div style={{ display: 'flex', alignContent: 'center', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }}></span>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
                Ongoing (Ordered) <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.95rem' }}>({displayedOngoing.length})</span>
              </h2>
            </div>
            {displayedOngoing.length > 0 ? (
              <>
              <div className="eco-packages-grid">
                {ongoingPage.pageItems.map((pkg) => renderPackageCard(pkg, false))}
              </div>
              <Pagination page={ongoingPage.page} totalPages={ongoingPage.totalPages} totalItems={ongoingPage.totalItems} onPageChange={ongoingPage.setPage} />
              </>
            ) : (
              <div className="eco-empty" style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                No ongoing packages.
              </div>
            )}
          </div>

          {/* Past packages: picked up, or expired without being reserved */}
          <div>
            <div style={{ display: 'flex', alignContent: 'center', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#94a3b8', display: 'inline-block' }}></span>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
                Picked up &amp; expired <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.95rem' }}>({displayedExpired.length})</span>
              </h2>
            </div>
            {displayedExpired.length > 0 ? (
              <>
              <div className="eco-packages-grid" style={{ opacity: 0.65 }}>
                {expiredPage.pageItems.map((pkg) => renderPackageCard(pkg, true))}
              </div>
              <Pagination page={expiredPage.page} totalPages={expiredPage.totalPages} totalItems={expiredPage.totalItems} onPageChange={expiredPage.setPage} />
              </>
            ) : (
              <div className="eco-empty" style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                No picked up or expired packages.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div>
          {/* Consumer View */}
          {displayedFavorites.length > 0 && (
            <div style={{ marginBottom: '40px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <i className="bi bi-heart-fill" style={{ color: '#ef4444', fontSize: '1.1rem' }}></i>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
                  From Your Favorites <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.95rem' }}>({displayedFavorites.length})</span>
                </h2>
              </div>
              <div className="eco-packages-grid">
                {favoritesPage.pageItems.map((pkg) => renderPackageCard(pkg, false))}
              </div>
              <Pagination page={favoritesPage.page} totalPages={favoritesPage.totalPages} totalItems={favoritesPage.totalItems} onPageChange={favoritesPage.setPage} />
            </div>
          )}

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text)' }}>
                All Packages <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.95rem' }}>({displayedPackages.length})</span>
              </h2>
            </div>
            {displayedPackages.length > 0 ? (
              <>
              <div className="eco-packages-grid">
                {packagesPage.pageItems.map((pkg) => renderPackageCard(pkg, false))}
              </div>
              <Pagination page={packagesPage.page} totalPages={packagesPage.totalPages} totalItems={packagesPage.totalItems} onPageChange={packagesPage.setPage} />
              </>
            ) : (
              <div className="eco-empty" style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
                {preferredCats.length > 0
                  ? 'No packages found matching your category preferences.'
                  : 'No packages found.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter Modal */}
      </>
      )}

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
            <div style={{ borderBottom: '1px solid var(--border)', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="bi bi-sliders" style={{ color: '#8b5cf6' }}></i> Filter Packages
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
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    Search (Name or Description)
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={tempFilters.name}
                    onChange={handleTempFilterChange}
                    className="eco-input"
                    placeholder="Enter keywords..."
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  />
                </div>
                <div className="row g-2" style={{ marginBottom: '16px' }}>
                  <div className="col-6">
                    <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                      Min Price
                    </label>
                    <input
                      type="number"
                      name="minPrice"
                      value={tempFilters.minPrice}
                      onChange={handleTempFilterChange}
                      placeholder="0"
                      className="eco-input"
                      style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                    />
                  </div>
                  <div className="col-6">
                    <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                      Max Price
                    </label>
                    <input
                      type="number"
                      name="maxPrice"
                      value={tempFilters.maxPrice}
                      onChange={handleTempFilterChange}
                      placeholder="100"
                      className="eco-input"
                      style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                    />
                  </div>
                </div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    Category
                  </label>
                  <select
                    name="category"
                    value={tempFilters.category}
                    onChange={handleTempFilterChange}
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    <option value="">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '13.5px', marginBottom: '6px' }}>
                    City
                  </label>
                  <select
                    name="city"
                    value={tempFilters.city}
                    onChange={handleTempFilterChange}
                    className="eco-input"
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {!isShopper && <option value="">All Cities</option>}
                    {cities.map((city) => (
                      <option key={city} value={city}>{city}</option>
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

      {/* Preferences Modal */}
      {showPrefModal && (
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
          onClick={() => setShowPrefModal(false)}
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
            <div style={{ borderBottom: '1px solid var(--border)', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="bi bi-sliders2" style={{ color: '#10b981' }}></i> Set Preferences
              </h5>
              <button
                type="button"
                onClick={() => setShowPrefModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSavePreferences}>
              <div style={{ padding: '24px' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '16px' }}>
                  Select the categories you prefer. Only packages matching these categories will be displayed. If you select none, all packages are shown.
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setModalSelectedCats(categories.map((c) => c.id))}
                    className="eco-btn eco-btn-ghost"
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalSelectedCats([])}
                    className="eco-btn eco-btn-ghost"
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                  >
                    Deselect All
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '250px', overflowY: 'auto' }}>
                  {categories.map((c) => {
                    const isChecked = modalSelectedCats.some((id) => Number(id) === Number(c.id));
                    return (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '14px' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleModalCategoryPref(c.id)}
                          style={{ width: '18px', height: '18px', accentColor: '#10b981' }}
                        />
                        <span style={{ fontWeight: 500 }}>{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--border)', padding: '16px 24px', display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowPrefModal(false)}
                  className="eco-btn eco-btn-cancel"
                  style={{ margin: 0, flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="eco-btn eco-btn-primary"
                  style={{ margin: 0, flex: 1, background: '#10b981', border: 'none', justifyContent: 'center' }}
                >
                  Save Preferences
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
