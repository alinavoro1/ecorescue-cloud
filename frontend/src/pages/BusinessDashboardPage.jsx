import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';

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

  const notify = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => {
      setMessage((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  };

  const fetchDashboard = async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const res = await api.get(`/api/businesses/${businessId}/dashboard`);
      setDashboard(res.data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [businessId]);

  const handleFulfillOrder = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Finalizare comandă',
      message: `Confirmați că această comandă (#${orderId}) a fost ridicată de client?`,
      confirmText: 'Confirmă ridicarea',
      variant: 'success',
    });
    if (!confirmed) return;
    setActionLoading(true);
    try {
      await api.post(`/api/orders/${orderId}/fulfill`);
      notify('success', `Comanda #${orderId} a fost marcată ca finalizată / ridicată!`);
      fetchDashboard();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Eroare la finalizarea comenzii.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Anulare comandă',
      message: `Sigur doriți să anulați comanda #${orderId}?`,
      confirmText: 'Anulează comanda',
      variant: 'danger',
    });
    if (!confirmed) return;
    setActionLoading(true);
    try {
      await api.post(`/api/orders/${orderId}/cancel`);
      notify('success', `Comanda #${orderId} a fost anulată.`);
      fetchDashboard();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Eroare la anularea comenzii.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isBusiness && !isAdmin) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto', textAlign: 'center' }}>
        <div className="eco-card" style={{ padding: '30px' }}>
          <h2>Acces Restricționat</h2>
          <p style={{ color: 'var(--text-muted)' }}>Acest panou este dedicat doar comercianților parteneri.</p>
          <Link to="/" className="eco-btn eco-btn-primary">Înapoi la Pagina Principală</Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        <div className="spinner-border text-success" role="status" style={{ marginBottom: '12px' }}></div>
        <div>Se încarcă tabloul de bord al comerciantului...</div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="alert alert-danger" style={{ maxWidth: '700px', margin: '40px auto' }}>
        Nu s-au putut încărca datele pentru acest magazin.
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
              <h1 style={{ margin: 0, fontSize: '1.85rem' }}>Dashboard Comerciant</h1>
              <span className="badge badge-green" style={{ fontSize: '13px' }}>{business.name}</span>
            </div>
            <p style={{ color: 'var(--text-muted)', margin: '6px 0 0', fontSize: '14px' }}>
              {business.city}, {business.street} • Gestiune pachete, monitorizare rezervări și impact
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/packages/new" className="eco-btn eco-btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span>+</span> Publică Pachet Nou
            </Link>
            <Link to={`/businesses/${business.id}/stats`} className="eco-btn eco-btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="bi bi-graph-up"></i> Statistici Financiare
            </Link>
            <Link to={`/businesses/${business.id}`} className="eco-btn eco-btn-ghost">
              Profil Magazin
            </Link>
          </div>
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

      {/* KPI Cards (4 Cards requested) */}
      <div className="row g-3" style={{ marginBottom: '30px' }}>
        {/* 1. Pachete Publicate */}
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
                  Publicate
                </span>
                <span style={{ fontSize: '1.4rem', color: '#3b82f6' }}><i className="bi bi-box-seam"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#1e3a8a', marginTop: '6px' }}>
                {kpis.totalPublished}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Total pachete create în platformă
            </div>
          </div>
        </div>

        {/* 2. Pachete Rezervate */}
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
                  Rezervate Activ
                </span>
                <span style={{ fontSize: '1.4rem', color: '#f59e0b' }}><i className="bi bi-clock-history"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#b45309', marginTop: '6px' }}>
                {kpis.totalReserved}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: '#92400e', marginTop: '8px' }}>
              {kpis.totalReserved > 0 ? 'În așteptare de ridicare de către clienți' : 'Nicio rezervare în curs'}
            </div>
          </div>
        </div>

        {/* 3. Pachete Disponibile */}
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
                  Disponibile
                </span>
                <span style={{ fontSize: '1.4rem', color: '#10b981' }}><i className="bi bi-check-circle"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#065f46', marginTop: '6px' }}>
                {kpis.totalAvailable}
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Pachete active gata de cumpărare
            </div>
          </div>
        </div>

        {/* 4. Venit Total & Salvate */}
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
                  Venituri Încasate
                </span>
                <span style={{ fontSize: '1.4rem', color: '#8b5cf6' }}><i className="bi bi-currency-dollar"></i></span>
              </div>
              <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#5b21b6', marginTop: '6px' }}>
                {kpis.totalRevenue} <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>lei</span>
              </div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Din {kpis.totalFulfilled} pachete salvate și ridicate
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
          <span>Istoricul Rezervărilor ({reservationHistory.length})</span>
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
          <span>Pachete Publicate ({packages.length})</span>
        </button>
      </div>

      {/* Tab 1: Istoricul Rezervărilor */}
      {activeTab === 'reservations' && (
        <div className="eco-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
              Toate Rezervările Magazinului
            </h2>
            <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Comenzile active pot fi marcate ca ridicate direct de aici
            </span>
          </div>

          {reservationHistory.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="eco-table">
                <thead>
                  <tr>
                    <th style={{ width: '70px', textAlign: 'center' }}>ID</th>
                    <th>Pachet</th>
                    <th>Client</th>
                    <th>Telefon</th>
                    <th>Preț</th>
                    <th>Data Rezervării</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center', width: '200px' }}>Acțiuni Comerciant</th>
                  </tr>
                </thead>
                <tbody>
                  {reservationHistory.map((r) => {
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
                          {r.createdAt ? new Date(r.createdAt).toLocaleString('ro-RO', { dateStyle: 'short', timeStyle: 'short' }) : '–'}
                        </td>
                        <td>
                          {isOngoing && (
                            <span className="badge badge-amber" style={{ padding: '5px 10px', fontSize: '12px' }}>
                              In asteptare ridicare
                            </span>
                          )}
                          {isFulfilled && (
                            <span className="badge badge-green" style={{ padding: '5px 10px', fontSize: '12px' }}>
                              Ridicat / Finalizat
                            </span>
                          )}
                          {isCancelled && (
                            <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c', padding: '5px 10px', fontSize: '12px' }}>
                              ✕ Anulată
                            </span>
                          )}
                          {!isOngoing && !isFulfilled && !isCancelled && (
                            <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>
                              {r.status}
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
                                title="Marchează comanda ca predată clientului"
                              >
                                ✓ Predă Clientului
                              </button>
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleCancelOrder(r.id)}
                                className="eco-btn eco-btn-cancel"
                                style={{ padding: '6px 10px', fontSize: '12px' }}
                                title="Anulează această rezervare"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                              {isFulfilled ? 'Finalizată' : 'Fără acțiuni'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Nu există încă nicio rezervare înregistrată pentru acest magazin.
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Pachete Publicate */}
      {activeTab === 'packages' && (
        <div className="eco-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
              Toate Pachetele Publicate
            </h2>
            <Link to="/packages/new" className="eco-btn eco-btn-primary" style={{ padding: '6px 14px', fontSize: '13px' }}>
              + Adaugă Pachet
            </Link>
          </div>

          {packages.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="eco-table">
                <thead>
                  <tr>
                    <th style={{ width: '70px', textAlign: 'center' }}>ID</th>
                    <th>Nume Pachet</th>
                    <th>Categorie</th>
                    <th>Preț</th>
                    <th>Status Curent</th>
                    <th>Rezervat De</th>
                    <th style={{ textAlign: 'center', width: '150px' }}>Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {packages.map((pkg) => (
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
                          <span className="badge badge-green">✓ Disponibil</span>
                        )}
                        {pkg.status === 'reserved' && (
                          <span className="badge badge-amber">⏳ Rezervat</span>
                        )}
                        {pkg.status === 'fulfilled' && (
                          <span className="badge badge-purple">✓ Ridicat</span>
                        )}
                        {pkg.status === 'expired' && (
                          <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>Expirat</span>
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
                            Vezi
                          </Link>
                          <Link to={`/packages/${pkg.id}/edit`} className="eco-btn eco-btn-ghost" style={{ padding: '5px 10px', fontSize: '12px' }}>
                            Editează
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Nu aveți încă pachete publicate. Apăsați pe "+ Adaugă Pachet" pentru a începe!
            </div>
          )}
        </div>
      )}
    </div>
  );
}

