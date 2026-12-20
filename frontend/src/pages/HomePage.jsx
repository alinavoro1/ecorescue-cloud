import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
  const { user, isAdmin, isBusiness, isConsumer } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAdmin) {
      if (isBusiness && user?.business?.id) {
        navigate(`/businesses/${user.business.id}`);
      } else {
        navigate('/packages');
      }
    }
  }, [isAdmin, isBusiness, isConsumer, user, navigate]);

  // The home dashboard is admin-only; everyone else is redirected above
  if (!isAdmin) return null;

  return (
    <div style={{ maxWidth: '1060px', margin: '0 auto', padding: '10px 16px' }}>
      <div style={{ textAlign: 'center', marginBottom: '52px', paddingTop: '12px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '72px',
            height: '72px',
            background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
            borderRadius: '20px',
            marginBottom: '20px',
            fontSize: '2rem',
            boxShadow: '0 4px 20px rgba(16,185,129,0.15)',
          }}
        >
          🌿
        </div>
        <h1 style={{ fontSize: '2.4rem', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.03em', margin: '0 0 10px' }}>
          Welcome to <span style={{ color: 'var(--primary)' }}>EcoRescue</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', maxWidth: '460px', margin: '0 auto' }}>
          Manage your food delivery platform from one place.
        </p>
      </div>

      <div className="row g-3">
        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/businesses" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--primary)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>🏢</div>
            <div>
              <div className="eco-dashboard-label">Businesses</div>
              <div className="eco-dashboard-sub">Manage all businesses</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/business-types" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--secondary)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--secondary-soft)', color: 'var(--secondary)' }}>🏷️</div>
            <div>
              <div className="eco-dashboard-label">Business Types</div>
              <div className="eco-dashboard-sub">Categories of business</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/consumers" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--primary)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>👥</div>
            <div>
              <div className="eco-dashboard-label">Consumers</div>
              <div className="eco-dashboard-sub">View & manage users</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/categories" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--secondary)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--secondary-soft)', color: 'var(--secondary)' }}>🗂️</div>
            <div>
              <div className="eco-dashboard-label">Categories</div>
              <div className="eco-dashboard-sub">Food package categories</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/packages" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--amber)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--amber-soft)', color: '#b45309' }}>📦</div>
            <div>
              <div className="eco-dashboard-label">Packages</div>
              <div className="eco-dashboard-sub">Eco food packages</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/orders" className="eco-dashboard-tile" style={{ borderTop: '3px solid var(--primary)' }}>
            <div className="eco-dashboard-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>📋</div>
            <div>
              <div className="eco-dashboard-label">Orders</div>
              <div className="eco-dashboard-sub">All customer orders</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>

        <div className="col-12 col-sm-6 col-xl-4">
          <Link to="/impact" className="eco-dashboard-tile" style={{ borderTop: '3px solid #06b6d4' }}>
            <div className="eco-dashboard-icon" style={{ background: '#ecfeff', color: '#0891b2' }}>🌱</div>
            <div>
              <div className="eco-dashboard-label">Environmental Impact</div>
              <div className="eco-dashboard-sub">Environmental statistics & food saved</div>
            </div>
            <span className="eco-dashboard-arrow">→</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

