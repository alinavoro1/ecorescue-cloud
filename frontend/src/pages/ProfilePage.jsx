import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/useAuth';
import { useDialog } from '../context/useDialog';

export default function ProfilePage() {
  const { user, isAuthenticated, isConsumer, isAdmin, isBusiness, updateCurrentUser, logout } = useAuth();
  const { showConfirm, showAlert } = useDialog();
  const navigate = useNavigate();
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError(null);
    if (!deletePassword) {
      setDeleteError('Please enter your password to delete your account.');
      return;
    }
    const confirmed = await showConfirm({
      title: 'Delete your account',
      message: 'Your account, favorites and preferences will be deleted for good. Active reservations will be cancelled. This cannot be undone.',
      confirmText: 'Delete my account',
      variant: 'danger',
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      const res = await api.delete('/api/auth/account', { data: { password: deletePassword } });
      logout();
      await showAlert({ title: 'Account deleted', message: res.data.message });
      navigate('/');
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete the account.');
    } finally {
      setDeleting(false);
    }
  };
  // Only customers have extra profile data to load
  const [loading, setLoading] = useState(() => Boolean(user && isConsumer));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Form states
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Consumer-only states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [favoriteBusinessIds, setFavoriteBusinessIds] = useState([]);
  const [preferredCategoryIds, setPreferredCategoryIds] = useState([]);

  // Available options
  const [allBusinesses, setAllBusinesses] = useState([]);
  const [allCategories, setAllCategories] = useState([]);

  const notify = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  };

  const userId = user?.id;

  useEffect(() => {
    if (!userId || !isConsumer) return undefined;

    let ignore = false;
    Promise.all([
        api.get('/api/consumer/profile'),
        api.get('/api/businesses'),
        api.get('/api/categories'),
      ])
        .then(([pRes, bRes, cRes]) => {
          if (ignore) return;
          const p = pRes.data;
          setFirstName(p.firstName || '');
          setLastName(p.lastName || '');
          setPhoneNumber(p.phoneNumber || '');
          setFavoriteBusinessIds((p.favoriteBusinesses || []).map((b) => b.id));
          setPreferredCategoryIds((p.preferredCategories || []).map((c) => c.id));
          setAllBusinesses(bRes.data?.businesses || []);
          setAllCategories(cRes.data || []);
        })
        .catch((err) => {
          console.error('Error fetching consumer data:', err);
        })
        .finally(() => {
          if (!ignore) setLoading(false);
        });
    return () => {
      ignore = true;
    };
  }, [userId, isConsumer]);

  const handleToggleBusiness = (id) => {
    setFavoriteBusinessIds((prev) =>
      prev.includes(id) ? prev.filter((bId) => bId !== id) : [...prev, id]
    );
  };

  const handleToggleCategory = (id) => {
    setPreferredCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage(null);

    if (newPassword && newPassword !== confirmPassword) {
      notify('error', 'The new password and its confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      // 1. If Consumer, always save profile details & preferred categories directly!
      if (isConsumer) {
        const catNumbers = preferredCategoryIds.map(Number);
        await api.put('/api/consumer/profile', {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phoneNumber: phoneNumber.trim(),
          favoriteBusinessIds: favoriteBusinessIds.map(Number),
          preferredCategoryIds: catNumbers,
          preferredCategories: catNumbers,
        });

        // Update scoped localStorage IMMEDIATELY with numbers
        const prefKey = user?.id ? `ecorescue_prefs_user_${user.id}` : 'ecorescue_prefs_guest';
        localStorage.setItem(prefKey, JSON.stringify(catNumbers));
      }

      // 2. Only update credentials if email changed or new password provided
      const emailChanged = email.trim() && email.trim().toLowerCase() !== (user?.email || '').toLowerCase();
      const passwordChanged = Boolean(newPassword);

      if (emailChanged || passwordChanged) {
        if (!currentPassword) {
          notify('error', 'Your current password is required to change your email or password.');
          setSaving(false);
          return;
        }

        const authRes = await api.put('/api/auth/profile', {
          email: email.trim(),
          currentPassword,
          newPassword: newPassword || undefined,
        });

        if (authRes.data?.user) {
          updateCurrentUser(authRes.data.user);
          setEmail(authRes.data.user.email || '');
        }
      } else if (isConsumer) {
        // Keep the cached user (name, favorites) in sync with what was just saved
        const meRes = await api.get('/api/auth/me');
        if (meRes.data?.user) {
          updateCurrentUser(meRes.data.user);
        }
      }

      // Clear password fields on success
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      notify('success', 'Your details and preferences have been saved!');
    } catch (err) {
      const errMsg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        'An error occurred while saving your changes.';
      notify('error', errMsg);
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated && !loading) {
    return (
      <div style={{ maxWidth: '600px', margin: '60px auto', textAlign: 'center' }}>
        <div className="eco-card" style={{ padding: '36px' }}>
          <h2>Login required</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
            You need to be logged in to access your account settings.
          </p>
          <Link to="/login" className="eco-btn eco-btn-primary">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        Loading profile...
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', paddingBottom: '40px' }}>
      {/* Header */}
      <div className="eco-page-header" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
            {isAdmin && '🛡️ Administrator Account'}
            {isBusiness && '🏪 Business Account'}
            {isConsumer && '👤 My Profile & Preferences'}
          </h1>
          {isAdmin && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                textTransform: 'uppercase',
                padding: '4px 10px',
                borderRadius: '999px',
                background: '#fee2e2',
                color: '#991b1b',
              }}
            >
              ADMIN
            </span>
          )}
          {isBusiness && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                textTransform: 'uppercase',
                padding: '4px 10px',
                borderRadius: '999px',
                background: '#e0e7ff',
                color: '#3730a3',
              }}
            >
              BUSINESS
            </span>
          )}
          {isConsumer && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                textTransform: 'uppercase',
                padding: '4px 10px',
                borderRadius: '999px',
                background: '#ecfdf5',
                color: '#065f46',
              }}
            >
              CONSUMER
            </span>
          )}
        </div>
        <p style={{ color: 'var(--text-muted)', margin: '6px 0 0', fontSize: '14px' }}>
          {isAdmin && 'Manage the login credentials of the administrator account.'}
          {isBusiness && 'Manage the login credentials of your business account.'}
          {isConsumer && 'Update your contact details, login credentials and product preferences.'}
        </p>
      </div>

      {/* Dismissible Alert Message */}
      {message && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '20px',
            fontSize: '14px',
            fontWeight: 600,
            background: message.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${message.type === 'success' ? '#10b981' : '#f87171'}`,
            color: message.type === 'success' ? '#047857' : '#b91c1c',
          }}
        >
          <span>
            {message.type === 'success' ? '✓ ' : '⚠️ '}
            {message.text}
          </span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 800,
              color: 'inherit',
              padding: '0 4px',
              fontSize: '16px',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Business info shortcut if business */}
      {isBusiness && user?.business && (
        <div
          className="eco-card"
          style={{
            padding: '18px 24px',
            marginBottom: '20px',
            background: '#f8fafc',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '15px' }}>{user.business.name}</div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {user.business.city}, {user.business.street}
            </div>
          </div>
          <Link
            to={`/businesses/${user.business.id}`}
            className="eco-btn eco-btn-outline"
            style={{ fontSize: '13px', padding: '6px 14px' }}
          >
            View Business Page →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Consumer Personal Details */}
        {isConsumer && (
          <div className="eco-card" style={{ padding: '24px', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>👤</span> Contact Details
            </h2>
            <div className="row g-3">
              <div className="col-12 col-sm-6">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  First Name
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  placeholder="e.g. Alex"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>
              <div className="col-12 col-sm-6">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Last Name
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  placeholder="e.g. Popescu"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>
              <div className="col-12">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  required
                  placeholder="e.g. 0712345678"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Credentials & Security Section (For All Roles) */}
        <div className="eco-card" style={{ padding: '24px', marginBottom: '22px' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🔒</span> Login & Security
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
            Change the email address or password of your account. Any credential change must be confirmed with your current password.
          </p>

          <div className="row g-3">
            <div className="col-12">
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="eco-input"
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
              />
            </div>

            <div className="col-12 col-sm-6">
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                New Password
              </label>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                (Optional – leave empty to keep the current one)
              </span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="eco-input"
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
              />
            </div>

            <div className="col-12 col-sm-6">
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                Confirm New Password
              </label>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                (Repeat the new password)
              </span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat the new password"
                className="eco-input"
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
              />
            </div>

            <div className="col-12" style={{ marginTop: '16px' }}>
              <div
                style={{
                  padding: '14px',
                  background: '#f8fafc',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                }}
              >
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Current Password
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }}>
                  Enter your current password to confirm the new email address or password.
                </span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px', background: '#fff' }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Consumer: Favorite Stores */}
        {isConsumer && (
          <div className="eco-card" style={{ padding: '24px', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>⭐</span> Favorite Shops & Restaurants
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Packages from your favorite businesses are highlighted on the packages page.
            </p>

            <div className="row g-2">
              {allBusinesses.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>There are no businesses available at the moment.</div>
              ) : (
                allBusinesses.map((b) => {
                  const isFav = favoriteBusinessIds.includes(b.id);
                  return (
                    <div key={b.id} className="col-12 col-sm-6">
                      <div
                        onClick={() => handleToggleBusiness(b.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: `2px solid ${isFav ? 'var(--primary)' : 'var(--border)'}`,
                          background: isFav ? 'var(--primary-soft)' : '#fff',
                          cursor: 'pointer',
                          transition: 'all 0.18s ease',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '14px' }}>{b.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{b.city}</div>
                        </div>
                        <span style={{ fontSize: '1.25rem', color: isFav ? 'var(--primary)' : '#cbd5e1' }}>
                          {isFav ? '★' : '☆'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Consumer: Preferred Categories */}
        {isConsumer && (
          <div className="eco-card" style={{ padding: '24px', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>🏷️</span> Preferred Food Categories
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Select the food categories you are interested in to filter packages automatically.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {allCategories.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>There are no categories available.</div>
              ) : (
                allCategories.map((c) => {
                  const isPref = preferredCategoryIds.includes(c.id);
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => handleToggleCategory(c.id)}
                      style={{
                        padding: '7px 16px',
                        borderRadius: '20px',
                        border: `1.5px solid ${isPref ? 'var(--primary)' : 'var(--border)'}`,
                        background: isPref ? 'var(--primary)' : '#fff',
                        color: isPref ? '#fff' : 'var(--text)',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                        transition: 'all 0.18s ease',
                      }}
                    >
                      {isPref ? '✓ ' : '+ '}
                      {c.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button
            type="submit"
            disabled={saving}
            className="eco-btn eco-btn-primary"
            style={{
              padding: '12px 28px',
              fontSize: '15px',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {isConsumer && !isAdmin && !isBusiness && (
        <form onSubmit={handleDeleteAccount} className="eco-form-card" style={{ marginTop: '28px', border: '1px solid #fecaca' }}>
          <p className="eco-form-title" style={{ color: 'var(--danger)' }}>
            <i className="bi bi-trash3" style={{ marginRight: '8px' }}></i>Delete account
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: 0 }}>
            Deletes your account and personal data. Active reservations are cancelled; the stores keep the anonymous history of
            the packages you picked up.
          </p>
          {deleteError && (
            <div style={{ background: '#fee', border: '1px solid #fca', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: '14px', color: 'var(--danger)', fontSize: '14px' }}>
              ⚠️ {deleteError}
            </div>
          )}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '220px' }}>
              <label htmlFor="deletePassword" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>Your password</label>
              <input
                id="deletePassword"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className="eco-input"
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <button type="submit" disabled={deleting} className="eco-btn eco-btn-danger">
              {deleting ? 'Deleting...' : 'Delete my account'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
