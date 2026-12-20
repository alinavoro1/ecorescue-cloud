import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

export default function BusinessStatsPage() {
  const { id } = useParams();
  const [stats, setStats] = useState(null);
  const [period, setPeriod] = useState('all_time');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    api.get(`/api/businesses/${id}/stats`, { params: { period } })
      .then((res) => {
        if (!ignore) setStats(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    // Ignore the answer of a previous period if the user switched quickly
    return () => {
      ignore = true;
    };
  }, [id, period]);

  if (loading && !stats) return <div style={{ textAlign: 'center', padding: '50px' }}>Loading statistics...</div>;
  if (!stats) return <div className="alert alert-danger">Failed to load statistics</div>;

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <Link to={`/businesses/${id}`} className="eco-btn eco-btn-ghost" style={{ padding: '6px 12px', marginBottom: '8px' }}>
            ← Back to Store
          </Link>
          <h1 style={{ margin: 0, fontSize: '1.8rem' }}>Analytics & Sales Statistics</h1>
          <p style={{ color: 'var(--text-muted)', margin: '4px 0 0' }}>{stats.business?.name}</p>
        </div>

        {/* Period Selector */}
        <div style={{ display: 'flex', gap: '6px', background: 'var(--surface)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          {[
            { id: 'all_time', label: 'All Time' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'last_week', label: 'Last Week' },
            { id: 'today', label: 'Today' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              style={{
                border: 'none',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                background: period === p.id ? 'var(--primary)' : 'transparent',
                color: period === p.id ? '#fff' : 'var(--text-muted)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Tiles */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-md-4">
          <div className="eco-card" style={{ borderTop: '4px solid var(--primary)', textAlign: 'center', padding: '24px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Revenue</div>
            <div style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--primary)', margin: '6px 0' }}>
              {stats.totalRevenue} <span style={{ fontSize: '1.1rem' }}>lei</span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>From fulfilled orders</div>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="eco-card" style={{ borderTop: '4px solid var(--secondary)', textAlign: 'center', padding: '24px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Packages Saved</div>
            <div style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--secondary)', margin: '6px 0' }}>
              {stats.totalOrders}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Meals rescued from waste</div>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="eco-card" style={{ borderTop: '4px solid var(--danger)', textAlign: 'center', padding: '24px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Cancelled / Expired</div>
            <div style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--danger)', margin: '6px 0' }}>
              {stats.totalCancelled}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Unfulfilled packages</div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Category Breakdown */}
        <div className="col-12 col-md-6">
          <div className="eco-card" style={{ height: '100%', padding: '24px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '16px' }}>Category Breakdown</h3>
            {stats.categoryStats && stats.categoryStats.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {stats.categoryStats.map((c, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#f8fafc', borderRadius: '10px' }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{c.categoryName}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{c.total} packages sold</div>
                    </div>
                    <div style={{ fontWeight: 800, color: 'var(--primary)' }}>
                      {c.revenue} lei
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4" style={{ color: 'var(--text-muted)' }}>No category data for this period.</div>
            )}
          </div>
        </div>

        {/* Monthly Revenue Breakdown */}
        <div className="col-12 col-md-6">
          <div className="eco-card" style={{ height: '100%', padding: '24px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '16px' }}>Revenue Timeline</h3>
            {stats.monthlyRevenue && stats.monthlyRevenue.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {stats.monthlyRevenue.map((m, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#f8fafc', borderRadius: '10px' }}>
                    <div style={{ fontWeight: 700 }}>{m.month}</div>
                    <div style={{ fontWeight: 800, color: 'var(--primary)' }}>{m.total} lei</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4" style={{ color: 'var(--text-muted)' }}>No monthly timeline data for this period.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

