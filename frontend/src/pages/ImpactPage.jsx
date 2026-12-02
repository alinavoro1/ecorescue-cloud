import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function ImpactPage() {
  const { isAdmin, isBusiness, isConsumer } = useAuth();
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/api/impact/stats')
      .then((res) => setImpact(res.data))
      .catch((err) => console.error('Failed to load impact stats:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '70px', color: 'var(--text-muted)' }}>
        <div className="spinner-border text-success" role="status" style={{ marginBottom: '14px' }}></div>
        <div>Se calculează impactul ecologic...</div>
      </div>
    );
  }

  if (!impact) {
    return (
      <div className="alert alert-danger" style={{ maxWidth: '600px', margin: '40px auto' }}>
        Nu s-au putut încărca statisticile ecologice.
      </div>
    );
  }

  const scope = impact.scope; // 'global' | 'business' | 'consumer'

  const pageTitle = scope === 'business'
    ? `Impactul Magazinului ${impact.businessName || ''}`
    : scope === 'consumer'
      ? 'Impactul Tău Personal'
      : 'Impactul Platformei EcoRescue';

  const pageSubtitle = scope === 'business'
    ? 'Statistici despre pachetele salvate de magazinul tău și contribuția la reducerea risipei alimentare.'
    : scope === 'consumer'
      ? 'Fiecare pachet pe care l-ai ridicat contribuie la reducerea risipei alimentare și a emisiilor de CO₂.'
      : 'Fiecare pachet salvat prin EcoRescue reduce risipa de alimente, economisește resurse prețioase și scade emisiile de dioxid de carbon.';

  const badgeLabel = scope === 'business'
    ? 'MAGAZIN PARTENER'
    : scope === 'consumer'
      ? 'CONTRIBUȚIA MEA'
      : 'MISIUNEA ECORESCUE';

  return (
    <div style={{ maxWidth: '1060px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* Page Header */}
      <div className="eco-page-header" style={{ textAlign: 'center', marginBottom: '36px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#ecfdf5', color: '#065f46', padding: '6px 16px', borderRadius: '20px', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>
          {badgeLabel}
        </div>
        <h1 style={{ fontSize: '2.4rem', fontWeight: 800, margin: '0 0 10px', color: 'var(--text)' }}>
          {pageTitle}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '16px', maxWidth: '650px', margin: '0 auto' }}>
          {pageSubtitle}
        </p>
      </div>

      {/* Zero-state for personal/business with no data */}
      {impact.packagesSaved === 0 && scope !== 'global' && (
        <div className="eco-card" style={{ padding: '36px', textAlign: 'center', marginBottom: '36px', borderTop: '4px solid #10b981' }}>
          <div style={{ fontSize: '2rem', marginBottom: '12px', color: '#10b981' }}>
            <i className="bi bi-leaf"></i>
          </div>
          <h3 style={{ fontWeight: 800, marginBottom: '8px' }}>
            {scope === 'consumer' ? 'Nicio comandă finalizată încă' : 'Niciun pachet finalizat încă'}
          </h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 20px' }}>
            {scope === 'consumer'
              ? 'Rezervă și ridică primul tău pachet pentru a începe să contribui la reducerea risipei alimentare!'
              : 'Publică pachete și marchează-le ca ridicate pentru a vedea impactul magazinului tău.'}
          </p>
          {scope === 'consumer' && (
            <Link to="/packages" className="eco-btn eco-btn-primary">
              Caută Pachete Disponibile
            </Link>
          )}
        </div>
      )}

      {/* Main 4 KPI Hero Tiles */}
      <div className="row g-4" style={{ marginBottom: '36px' }}>
        {/* 1. Pachete Salvate */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '26px 20px',
              textAlign: 'center',
              borderTop: '5px solid #10b981',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(16, 185, 129, 0.1)',
            }}
          >
            <div style={{ fontSize: '1.6rem', marginBottom: '6px', color: '#10b981' }}>
              <i className="bi bi-bag-check"></i>
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#065f46', lineHeight: 1.1 }}>
              {impact.packagesSaved}
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '8px', color: 'var(--text)' }}>
              Pachete Salvate
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {scope === 'consumer' ? 'Ridicate de tine' : 'De la risipa alimentară'}
            </div>
          </div>
        </div>

        {/* 2. Cantitate Estimată Mâncare Salvată */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '26px 20px',
              textAlign: 'center',
              borderTop: '5px solid #f59e0b',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(245, 158, 11, 0.1)',
            }}
          >
            <div style={{ fontSize: '1.6rem', marginBottom: '6px', color: '#f59e0b' }}>
              <i className="bi bi-basket2"></i>
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#b45309', lineHeight: 1.1 }}>
              {impact.foodSavedKg} <span style={{ fontSize: '1.2rem', fontWeight: 600 }}>kg</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '8px', color: 'var(--text)' }}>
              Alimente Salvate
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Estimare hrană comestibilă
            </div>
          </div>
        </div>

        {/* 3. Rezervări Finalizate */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '26px 20px',
              textAlign: 'center',
              borderTop: '5px solid #8b5cf6',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(139, 92, 246, 0.1)',
            }}
          >
            <div style={{ fontSize: '1.6rem', marginBottom: '6px', color: '#8b5cf6' }}>
              <i className="bi bi-check2-circle"></i>
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#5b21b6', lineHeight: 1.1 }}>
              {impact.completedOrders}
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '8px', color: 'var(--text)' }}>
              Rezervări Finalizate
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Comenzi onorate cu succes
            </div>
          </div>
        </div>

        {/* 4. CO2 sau Revenue (context-dependent) */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div
            className="eco-card"
            style={{
              padding: '26px 20px',
              textAlign: 'center',
              borderTop: '5px solid #06b6d4',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(6, 182, 212, 0.1)',
            }}
          >
            <div style={{ fontSize: '1.6rem', marginBottom: '6px', color: '#06b6d4' }}>
              <i className="bi bi-cloud-check"></i>
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#0e7490', lineHeight: 1.1 }}>
              {impact.co2SavedKg} <span style={{ fontSize: '1.2rem', fontWeight: 600 }}>kg</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '8px', color: 'var(--text)' }}>
              CO₂ Prevenit
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Emisii neajunse în atmosferă
            </div>
          </div>
        </div>
      </div>

      {/* Equivalencies Section */}
      <div className="eco-card" style={{ padding: '30px', marginBottom: '36px', background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)', border: '1px solid #bbf7d0' }}>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#065f46', marginTop: 0, marginBottom: '20px', textAlign: 'center' }}>
          Ce Înseamnă Acest Impact?
        </h2>

        <div className="row g-4 text-center">
          <div className="col-12 col-md-4">
            <div style={{ fontSize: '1.4rem', marginBottom: '8px', color: '#047857' }}>
              <i className="bi bi-tree"></i>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857' }}>
              {impact.treesEquivalent} Copaci
            </div>
            <div style={{ fontSize: '13px', color: '#065f46', marginTop: '4px' }}>
              Echivalentul absorbției anuale de CO₂
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div style={{ fontSize: '1.4rem', marginBottom: '8px', color: '#047857' }}>
              <i className="bi bi-egg-fried"></i>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857' }}>
              {impact.mealsRescued} Mese
            </div>
            <div style={{ fontSize: '13px', color: '#065f46', marginTop: '4px' }}>
              Porții de mâncare nutritivă salvată
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div style={{ fontSize: '1.4rem', marginBottom: '8px', color: '#047857' }}>
              <i className="bi bi-piggy-bank"></i>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857' }}>
              {scope === 'business' ? impact.totalRevenue : impact.moneySaved} lei
            </div>
            <div style={{ fontSize: '13px', color: '#065f46', marginTop: '4px' }}>
              {scope === 'business' ? 'Venituri generate din pachete salvate' : 'Bani economisiți cumpărând la preț redus'}
            </div>
          </div>
        </div>
      </div>

      {/* Global-only: Category Breakdown & Top Businesses */}
      {scope === 'global' && (
        <div className="row g-4" style={{ marginBottom: '36px' }}>
          {/* Categories Breakdown */}
          <div className="col-12 col-md-6">
            <div className="eco-card" style={{ padding: '26px', height: '100%' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '18px' }}>
                Salvare pe Categorii de Alimente
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {impact.categories?.map((cat) => (
                  <div key={cat.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600 }}>{cat.name}</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        <strong>{cat.count} pachete</strong> ({cat.kgSaved} kg)
                      </span>
                    </div>
                    <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.min(100, (cat.count / (impact.packagesSaved || 1)) * 100 * 2.5)}%`,
                          background: 'linear-gradient(90deg, #10b981, #059669)',
                          borderRadius: '4px',
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Contributing Businesses */}
          <div className="col-12 col-md-6">
            <div className="eco-card" style={{ padding: '26px', height: '100%' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '18px' }}>
                Magazine Partenere de Top
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {impact.topBusinesses?.map((b, idx) => (
                  <div
                    key={b.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      borderRadius: '10px',
                      background: idx === 0 ? '#fef3c7' : '#f8fafc',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '1.2rem', fontWeight: 800, color: idx === 0 ? '#b45309' : 'var(--text-muted)' }}>
                        #{idx + 1}
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '14px' }}>{b.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{b.city}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="badge badge-green" style={{ fontSize: '12px', padding: '4px 10px' }}>
                        {b.packagesSaved} pachete
                      </span>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        ~{b.kgSaved} kg hrană
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Business-only: extra stats row */}
      {scope === 'business' && impact.totalOrders > 0 && (
        <div className="eco-card" style={{ padding: '24px', marginBottom: '36px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '16px' }}>
            Rezumat Activitate Magazin
          </h3>
          <div className="row g-3">
            <div className="col-12 col-sm-4 text-center">
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--primary)' }}>{impact.totalOrders}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>Total rezervări primite</div>
            </div>
            <div className="col-12 col-sm-4 text-center">
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#10b981' }}>{impact.completedOrders}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>Comenzi finalizate</div>
            </div>
            <div className="col-12 col-sm-4 text-center">
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#5b21b6' }}>{impact.totalRevenue} lei</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>Venituri încasate</div>
            </div>
          </div>
        </div>
      )}

      {/* Call to action - only for consumer/guest */}
      {(scope === 'consumer' || scope === 'global') && (
        <div style={{ textAlign: 'center', marginTop: '20px' }}>
          <Link to="/packages" className="eco-btn eco-btn-primary" style={{ padding: '14px 32px', fontSize: '16px', fontWeight: 700 }}>
            Descoperă Pachete Disponibile
          </Link>
        </div>
      )}
    </div>
  );
}
