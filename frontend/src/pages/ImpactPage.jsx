import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/useAuth';

export default function ImpactPage() {
  // The stats depend on who is logged in (platform, business or customer)
  const { user } = useAuth();
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    api.get('/api/impact/stats')
      .then((res) => {
        if (!ignore) setImpact(res.data);
      })
      .catch((err) => console.error('Failed to load impact stats:', err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [user?.id]);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '70px', color: 'var(--text-muted)' }}>
        <div className="spinner-border text-success" role="status" style={{ marginBottom: '14px' }}></div>
        <div>Calculating the environmental impact...</div>
      </div>
    );
  }

  if (!impact) {
    return (
      <div className="alert alert-danger" style={{ maxWidth: '600px', margin: '40px auto' }}>
        Could not load the impact statistics.
      </div>
    );
  }

  const scope = impact.scope; // 'global' | 'business' | 'consumer'

  const pageTitle = scope === 'business'
    ? `Impact of ${impact.businessName || 'your business'}`
    : scope === 'consumer'
      ? 'Your Personal Impact'
      : 'EcoRescue Platform Impact';

  const pageSubtitle = scope === 'business'
    ? 'Statistics about the packages rescued by your business and its contribution to reducing food waste.'
    : scope === 'consumer'
      ? 'Every package you picked up helps reduce food waste and CO₂ emissions.'
      : 'Every package rescued through EcoRescue reduces food waste, saves valuable resources and lowers carbon dioxide emissions.';

  const badgeLabel = scope === 'business'
    ? 'PARTNER BUSINESS'
    : scope === 'consumer'
      ? 'MY CONTRIBUTION'
      : 'THE ECORESCUE MISSION';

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
            {scope === 'consumer' ? 'No completed orders yet' : 'No packages picked up yet'}
          </h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 20px' }}>
            {scope === 'consumer'
              ? 'Reserve and pick up your first package to start helping reduce food waste!'
              : 'Publish packages and mark them as picked up to see the impact of your business.'}
          </p>
          {scope === 'consumer' && (
            <Link to="/packages" className="eco-btn eco-btn-primary">
              Browse Available Packages
            </Link>
          )}
        </div>
      )}

      {/* Main 3 KPI Hero Tiles */}
      <div className="row g-4" style={{ marginBottom: '36px' }}>
        {/* 1. Packages Rescued */}
        <div className="col-12 col-md-4">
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
              Packages Rescued
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {scope === 'consumer' ? 'Picked up by you' : 'Saved from being wasted'}
            </div>
          </div>
        </div>

        {/* 2. Amount of food saved */}
        <div className="col-12 col-md-4">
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
              Food Saved
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Actual weight (estimated where missing)
            </div>
          </div>
        </div>

        {/* 3. CO2 Prevenit */}
        <div className="col-12 col-md-4">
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
              CO₂ Prevented
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Emissions kept out of the atmosphere
            </div>
          </div>
        </div>
      </div>

      {/* Equivalencies Section */}
      <div className="eco-card" style={{ padding: '30px', marginBottom: '36px', background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)', border: '1px solid #bbf7d0' }}>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#065f46', marginTop: 0, marginBottom: '20px', textAlign: 'center' }}>
          What Does This Impact Mean?
        </h2>

        <div className="row g-4 text-center">
          <div className="col-12 col-md-4">
            <div style={{ fontSize: '1.4rem', marginBottom: '8px', color: '#047857' }}>
              <i className="bi bi-tree"></i>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857' }}>
              {impact.treesEquivalent} Trees
            </div>
            <div style={{ fontSize: '13px', color: '#065f46', marginTop: '4px' }}>
              Equivalent of their yearly CO₂ absorption
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div style={{ fontSize: '1.4rem', marginBottom: '8px', color: '#047857' }}>
              <i className="bi bi-egg-fried"></i>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857' }}>
              {impact.mealsRescued} Meals
            </div>
            <div style={{ fontSize: '13px', color: '#065f46', marginTop: '4px' }}>
              Portions of nutritious food saved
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
              {scope === 'business' ? 'Revenue from rescued packages' : 'Money saved by buying at a discount'}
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
                Rescued Food by Category
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!impact.categories?.length && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No packages have been picked up yet.</div>
                )}
                {impact.categories?.map((cat) => (
                  <div key={cat.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600 }}>{cat.name}</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        <strong>{cat.count} packages</strong> ({cat.kgSaved} kg)
                      </span>
                    </div>
                    <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.min(100, (cat.count / (impact.packagesSaved || 1)) * 100)}%`,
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
                Top Partner Businesses
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {!impact.topBusinesses?.length && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No packages have been picked up yet.</div>
                )}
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
                        {b.packagesSaved} packages
                      </span>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        ~{b.kgSaved} kg of food
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Call to action - only for consumer/guest */}
      {(scope === 'consumer' || scope === 'global') && (
        <div style={{ textAlign: 'center', marginTop: '20px' }}>
          <Link to="/packages" className="eco-btn eco-btn-primary" style={{ padding: '14px 32px', fontSize: '16px', fontWeight: 700 }}>
            Discover Available Packages
          </Link>
        </div>
      )}
    </div>
  );
}
