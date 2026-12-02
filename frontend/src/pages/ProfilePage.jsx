import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, isAuthenticated, isConsumer, isAdmin, isBusiness, updateCurrentUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Form states
  const [email, setEmail] = useState('');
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

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    setEmail(user.email || '');

    if (isConsumer) {
      Promise.all([
        api.get('/api/consumer/profile'),
        api.get('/api/businesses'),
        api.get('/api/categories'),
      ])
        .then(([pRes, bRes, cRes]) => {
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
        .finally(() => setLoading(false));
    } else {
      // For Admin or Business, no consumer data needed
      setLoading(false);
    }
  }, [user, isConsumer]);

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
      notify('error', 'Noua parolă și confirmarea parolei nu se potrivesc.');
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
          notify('error', 'Parola curentă este obligatorie pentru a schimba adresa de email sau parola.');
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
        }
      }

      // Clear password fields on success
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      notify('success', 'Preferințele și datele au fost salvate cu succes!');
    } catch (err) {
      const errMsg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        'A apărut o eroare la salvarea modificărilor.';
      notify('error', errMsg);
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated && !loading) {
    return (
      <div style={{ maxWidth: '600px', margin: '60px auto', textAlign: 'center' }}>
        <div className="eco-card" style={{ padding: '36px' }}>
          <h2>Autentificare necesară</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
            Trebuie să fii conectat pentru a accesa setările contului.
          </p>
          <Link to="/login" className="eco-btn eco-btn-primary">
            Mergi la Autentificare
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        Se încarcă profilul...
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', paddingBottom: '40px' }}>
      {/* Header */}
      <div className="eco-page-header" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
            {isAdmin && '🛡️ Cont Administrator'}
            {isBusiness && '🏪 Cont Comerciant'}
            {isConsumer && '👤 Profilul Meu & Preferințe'}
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
          {isAdmin && 'Gestionează credențialele de securitate și datele de autentificare pentru contul de administrator.'}
          {isBusiness && 'Gestionează credențialele contului tău asociat companiei.'}
          {isConsumer && 'Actualizează datele de contact, credențialele contului și preferințele tale de produse.'}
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
            Vezi Pagina Magazinului →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Consumer Personal Details */}
        {isConsumer && (
          <div className="eco-card" style={{ padding: '24px', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>👤</span> Date de Contact
            </h2>
            <div className="row g-3">
              <div className="col-12 col-sm-6">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Prenume (First Name)
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  placeholder="ex: Alex"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>
              <div className="col-12 col-sm-6">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Nume (Last Name)
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  placeholder="ex: Popescu"
                  className="eco-input"
                  style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
              </div>
              <div className="col-12">
                <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Număr de Telefon
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  required
                  placeholder="ex: 0712345678"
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
            <span>🔒</span> Autentificare & Securitate
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
            Modifică adresa de email sau parola contului tău. Pentru orice schimbare de credențiale, este necesară confirmarea prin parola curentă.
          </p>

          <div className="row g-3">
            <div className="col-12">
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Adresă de Email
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
                Noua Parolă
              </label>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                (Opțional – lasă gol dacă nu o schimbi)
              </span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minim 6 caractere"
                className="eco-input"
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border)', borderRadius: '8px' }}
              />
            </div>

            <div className="col-12 col-sm-6">
              <label style={{ fontSize: '13px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                Confirmă Noua Parolă
              </label>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                (Repetă noua parolă)
              </span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repetă parola nouă"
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
                  Parola Curentă
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }}>
                  Introdu parola actuală pentru a confirma modificarea adresei de email sau a noii parole.
                </span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Introdu parola ta actuală"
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
              <span>⭐</span> Magazine & Restaurante Favorite
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Pachetele de la magazinele tale favorite vor apărea evidențiate pe prima pagină.
            </p>

            <div className="row g-2">
              {allBusinesses.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Nu există magazine disponibile momentan.</div>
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
              <span>🏷️</span> Categorii de Mâncare Preferate
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Selectează categoriile de mâncare care te interesează pentru a fi filtrate automat.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {allCategories.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Nu există categorii disponibile.</div>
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
            {saving ? 'Se salvează...' : 'Salvează Modificările'}
          </button>
        </div>
      </form>
    </div>
  );
}
